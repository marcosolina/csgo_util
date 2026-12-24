import { expect, type Locator, type Page } from '@playwright/test'
import { settings } from '../lib/settings'

/** A player of the page's list, from `GET /demmanager/demdata/users`. */
export interface IListedPlayer {
  steam_id: string
  user_name: string
}

/** The Teams page, `/teams`: the players to tick, the two teams made of them, and the buttons that ask the game server. */
export class TeamsPage {
  readonly page: Page
  /** Picks who is on the game server. */
  readonly pickButton: Locator
  /** Sets the teams on the game server. */
  readonly sendButton: Locator

  constructor(page: Page) {
    this.page = page
    this.pickButton = page.getByTestId('teams-pick')
    this.sendButton = page.getByRole('button', { name: 'Set these teams on the server' })
  }

  /** Opens the page and gives its list of players, in the order it shows them. */
  async open(): Promise<IListedPlayer[]> {
    const answer = this.page.waitForResponse('**/demmanager/demdata/users')
    await this.page.goto(`${settings().ui}/teams`)
    const { users } = (await (await answer).json()) as { users: IListedPlayer[] }
    await expect(this.pickButton).toBeVisible()
    expect(users.length, 'players in the local statistics').toBeGreaterThan(5)
    return users
  }

  /** The Steam IDs ticked in the page's list. */
  ticked(): Promise<string[]> {
    return this.page.locator('li input[type="checkbox"]:checked').evaluateAll((boxes) => boxes.map((box) => (box as HTMLInputElement).value))
  }

  /** The card of a team, by its title. */
  team(title: 'Terrorists' | 'Counter Terrorists'): Locator {
    return this.page.locator('.MuiCard-root').filter({ has: this.page.getByText(title, { exact: true }) }).last()
  }

  /** The test's own answer to one command of the page, in place of the game server's; the other commands go on. */
  async serverAnswers(command: 'ixigo_players' | 'ixigo_move', text: string | Promise<string>): Promise<void> {
    await this.page.route('**/ixigo-rcon-api/rcon/cmd', async (route) => {
      const body = route.request().postDataJSON() as { rcon_command: string }
      if (body.rcon_command.split(' ')[0] !== command) return route.fallback()
      await route.fulfill({ json: { rcon_response: await text } })
    })
  }
}

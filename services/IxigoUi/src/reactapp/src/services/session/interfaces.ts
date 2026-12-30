/** Who is signed in, as the site's host tells it (SessionController.java) */
export interface ISession {
  /** Whether the site takes sign-ins at all: without its key it does not */
  can_sign_in: boolean;
  /** Whether what is for the group is refused to others; until it is, the site only notes who would have been */
  is_asked: boolean;
  steam_id: string | null;
  /** As the Discord bot's page has it; null for who is not in the group */
  name: string | null;
  /** Null when nobody is signed in, or when the Discord bot does not say who is in the group */
  in_group: boolean | null;
}

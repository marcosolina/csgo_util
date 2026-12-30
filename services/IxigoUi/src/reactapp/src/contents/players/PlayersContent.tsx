import { useRef } from "react";
import { Card, CardContent, Grid, Link, List, ListItem, ListSubheader, Typography } from "@mui/material";
import { IxigoTextType } from "../../common/input";
import IxigoText from "../../common/input/IxigoText";
import IxigoSelect from "../../common/select/IxigoSelect";
import Case from "../../common/switch-case/Case";
import Switch from "../../common/switch-case/Switch";
import { DEFAULT_SPACING, NotistackVariant } from "../../lib/constants";
import { QueryStatus } from "../../lib/http-requests";
import ct from "../../assets/bots/counterterrorist.jpg";
import terr from "../../assets/bots/terrorist.jpg";
import Loading from "./Loading";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutline";
import IxigoSwitch from "../../common/switch/IxigoSwitch";
import IxigoTeam from "./IxigoTeam";
import { useGetTeams } from "../../services/players-manager";
import { accessOf, GroupAccess, useSession } from "../../services/session";
import SendIcon from "@mui/icons-material/Send";
import { useRconContentProvider } from "../rcon/useRconContentProvider";
import { useTranslation } from "react-i18next";
import IxigoFloatingButton from "../../common/floating-button/IxigoFloatingButton";
import { usePlayersContentProvider } from "./usePlayersContetProvider";
import { moveCommand, readMoved } from "./moveCommand";
import RconPassword from "../rcon/RconPassword";
import PickServerPlayers from "./PickServerPlayers";

const XS = 12;
const SM = 12;
const MD = 6;
const LG = 4;
const XL = 3;

const MIN_SELECTED_PLAYERS = 3;
const BASE_LANGUAGE_PATH = "page.players";
const MOVE_TEXTS = `${BASE_LANGUAGE_PATH}.move`;

let timeOut = setTimeout(() => {}, 100);

const PlayersContent = () => {
  const { t } = useTranslation();
  const pContent = usePlayersContentProvider();
  // The settings as they are when the teams are asked for: they can change while the page waits
  const latest = useRef(pContent);
  latest.current = pContent;

  const { getTeams, status: getTeamsStatus, response: getTeamsResp } = useGetTeams();
  const { request, queryState, sendCommand, password } = useRconContentProvider();
  // The teams are worked out for anybody; setting them on the server is for the group, with the password besides
  const { session, signIn } = useSession();
  const access = accessOf(session);

  const setPlayersHandler = () => {
    // Our CS2 plugin's command: the listed players to T, everybody else who plays to CT, then the game restarts
    const cmd = moveCommand(teams?.[0].team_members.map((t) => t.steam_id) ?? []);
    const newReq = { ...request };
    newReq.rcon_command = cmd;
    sendCommand(newReq, tellMoved);
  };

  // The server ran the command: whether anybody was moved is the plugin's to say
  const tellMoved = (answer: string) => {
    const moved = readMoved(answer);
    if (moved === undefined) {
      return { message: t(`${MOVE_TEXTS}.unknown`), variant: NotistackVariant.waring };
    }
    return moved > 0
      ? { message: t(`${MOVE_TEXTS}.moved`, { number: moved }), variant: NotistackVariant.success }
      : { message: t(`${MOVE_TEXTS}.nobody`), variant: NotistackVariant.waring };
  };

  const onSelectedPlayer = (stramId: string, addUser: boolean) => {
    const players = [...pContent.listOfSelectedPlayers];

    const index = players.indexOf(stramId);
    if (addUser && index < 0) {
      players.push(stramId);
    }

    if (index >= 0) {
      players.splice(index, 1);
    }

    // Time to tick a few more before the teams are asked for
    selectPlayers(players, 1000);
  };

  const selectPlayers = (players: string[], wait: number) => {
    clearTimeout(timeOut);
    if (players.length >= MIN_SELECTED_PLAYERS) {
      timeOut = setTimeout(() => {
        getTeams({
          steamIDs: players,
          numberOfMatches: latest.current.matchesToConsider,
          partitionScore: latest.current.scoreType,
          penaltyWeigth: latest.current.penaltyWeight,
        });
      }, wait);
    }

    pContent.setListOfSelectedPlayers(players);
  };

  // Teams made of an earlier choice are not those of a smaller one
  const areEnough = pContent.listOfSelectedPlayers.length >= MIN_SELECTED_PLAYERS;
  const teams = areEnough ? getTeamsResp?.data?.teams : undefined;
  const teamsStatus = areEnough ? getTeamsStatus : QueryStatus.idle;
  const isAnybodyInThem = teams?.some((team) => team.team_members.length > 0);

  return (
    <Switch value={pContent.state}>
      <Case case={QueryStatus.loading}>
        <Loading />
      </Case>
      <Case case={QueryStatus.success}>
        <Card>
          <CardContent>
            <Grid container spacing={DEFAULT_SPACING}>
              <Grid item xs={XS} sm={SM} md={MD} lg={LG} xl={XL}>
                <IxigoText
                  label={t(`${BASE_LANGUAGE_PATH}.labels.lblMatchesToConsider`) as string}
                  value={`${pContent.matchesToConsider}`}
                  type={IxigoTextType.number}
                  step={1}
                  onChange={(v) => pContent.setMatchesToConsider(parseInt(v))}
                />
              </Grid>
              <Grid item xs={XS} sm={SM} md={MD} lg={LG} xl={XL}>
                <IxigoSelect
                  label={t(`${BASE_LANGUAGE_PATH}.labels.lblScoreType`) as string}
                  possibleValues={pContent.possibleScoreTypesValues}
                  selectedValue={pContent.scoreType}
                  onChange={(v) => pContent.setScoreType(v)}
                />
              </Grid>
              <Grid item xs={XS} sm={SM} md={MD} lg={LG} xl={XL}>
                <IxigoText
                  label={t(`${BASE_LANGUAGE_PATH}.labels.lblPenalty`) as string}
                  type={IxigoTextType.number}
                  value={`${pContent.penaltyWeight}`}
                  step={0.1}
                  onChange={(v) => pContent.setPenaltyWeight(parseFloat(v))}
                />
              </Grid>
            </Grid>
          </CardContent>
        </Card>
        <Grid container spacing={DEFAULT_SPACING} marginTop={DEFAULT_SPACING}>
          <Grid item xs={XS} sm={SM} md={4} lg={LG} xl={4}>
            <Card>
              <CardContent>
                <List
                  sx={{ width: "100%", bgcolor: "background.paper" }}
                  subheader={<ListSubheader>{t(`${BASE_LANGUAGE_PATH}.labels.lblListPlayers`)}</ListSubheader>}
                >
                  {pContent.csgoPlayers?.map((player) => (
                    <ListItem key={player.steam_id}>
                      <IxigoSwitch
                        key={player.steam_id}
                        label={player.user_name}
                        value={player.steam_id}
                        checked={pContent.listOfSelectedPlayers.includes(player.steam_id)}
                        onChange={onSelectedPlayer}
                      />
                    </ListItem>
                  ))}
                </List>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={XS} sm={SM} md={8} lg={8} xl={8}>
            <Card>
              <CardContent>
                <Grid container spacing={DEFAULT_SPACING}>
                  <Grid item xs={XS} sm={6} data-testid="teams-password">
                    {/* Setting the teams on the game server is an RCON command: it needs the RCON password */}
                    <RconPassword />
                    {access !== GroupAccess.granted && (
                      <Typography variant="body2" color="text.secondary" marginTop={1} data-testid="teams-for-the-group">
                        {t(`${BASE_LANGUAGE_PATH}.group.${access}`)}{" "}
                        {access === GroupAccess.signIn && (
                          <Link component="button" type="button" variant="body2" onClick={signIn}>
                            {t("session.signInWithSteam")}
                          </Link>
                        )}
                      </Typography>
                    )}
                  </Grid>
                  <Grid item xs={XS} sm={6}>
                    <PickServerPlayers inList={pContent.csgoPlayers?.map((player) => player.steam_id) ?? []} least={MIN_SELECTED_PLAYERS} onPicked={(players) => selectPlayers(players, 0)} />
                  </Grid>
                  <Grid item xs={XS} sm={6}>
                    <IxigoTeam
                      picture={terr}
                      title={t(`${BASE_LANGUAGE_PATH}.labels.lblTeamTerrorist`)}
                      team={teams?.[0]}
                      status={teamsStatus}
                    />
                  </Grid>
                  <Grid item xs={XS} sm={6}>
                    <IxigoTeam
                      picture={ct}
                      title={t(`${BASE_LANGUAGE_PATH}.labels.lblTeamCt`)}
                      team={teams?.[1]}
                      status={teamsStatus}
                    />
                  </Grid>
                </Grid>
              </CardContent>
            </Card>
          </Grid>
        </Grid>
        {isAnybodyInThem && password && access === GroupAccess.granted && (
          <IxigoFloatingButton
            onClick={setPlayersHandler}
            tooltip={t(`${BASE_LANGUAGE_PATH}.labels.lblBtnSetPlayers`) as string}
            loading={queryState === QueryStatus.loading}
            icon={<SendIcon />}
          />
        )}
      </Case>
      <Case case={QueryStatus.error}>
        <Grid item xs={12} textAlign={"center"}>
          <ErrorOutlineIcon color="error" fontSize="large" />
        </Grid>
      </Case>
    </Switch>
  );
};

export default PlayersContent;

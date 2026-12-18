import { Box, Typography } from '@mui/material';
import headshot from "../../../../assets/icons/hs.png";
import flashbang from "../../../../assets/icons/flashbang.png";
import death from "../../../../assets/icons/death.png";
import bomb from "../../../../assets/icons/bomb.png";
import { WEAPONG_IMAGE } from "../../weaponImage";

type DetailPanelProps = {
  events: any[];
  getUsernameAndTeam: (steamid: string) => { username: string; team: string };
};

const eventNameDesc: { [key: string]: string } = {
    hostage_rescued: "rescued the hostage",
    bomb_planted: "planted the bomb",
    bomb_defused: "defused the bomb",
  };

/**
 * The weapon the game gives a death with no killer (a fall, the server killing everyone at a match's end): the player
 * is both killer and victim, and there is no picture of it
 */
const NO_KILLER = "world";

/** The weapon of a death by the bomb's explosion: no killer at all (no steamid), which would read as a kill by "Bot" */
const BOMB = "planted_c4";

const DetailPanel: React.FC<DetailPanelProps> = ({ events, getUsernameAndTeam }) => {
  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        margin: "auto",
        width: "100%",
      }}
    >
      {events.map((event: any, i) => {
            const { username: steamidUsername, team: steamidTeam } = getUsernameAndTeam(event.steamid);
            if (event.victimsteamid && (event.weapon === NO_KILLER || event.weapon === BOMB)) {
              const { username, team } = getUsernameAndTeam(event.victimsteamid);
              return (
                <Box key={i} data-testid="round-death" sx={{ display: "flex", flexDirection: "row", alignItems: "center" }}>
                  <Typography>{`${new Date(event.eventtime * 1000).toISOString().substr(14, 5)}: `}</Typography>
                  {event.weapon === BOMB ? (
                    <img height="20px" style={{ padding: "0 5px" }} src={bomb} alt="The bomb" />
                  ) : (
                    <img height="20px" style={{ padding: "0 5px" }} src={death} alt="" />
                  )}
                  <Typography>
                    <span style={{ color: team === "team1" ? "#90caf9" : "orange" }}>{username}</span> died
                  </Typography>
                </Box>
              );
            }
            if (event.victimsteamid) {
              const { username: victimsteamidUsername, team: victimsteamidTeam } = getUsernameAndTeam(
                event.victimsteamid
              );
              const { username: assisterUsername, team: assisterTeam } = getUsernameAndTeam(event.assister);
              const { username: flashAssisterUsername, team: flashAssisterTeam } = getUsernameAndTeam(
                event.flashassister
              );
              // A flash assist: the statistics name the player whose flash helped (`flashassister`, empty for none),
              // whom the CS2 parser also records as the assister; like the game's kill feed, the flash goes before
              // that assister's name, shown once
              const flashAssister: string = event.flashassister || "";
              const flash = <img height="20px" style={{ padding: "0 5px", verticalAlign: "middle" }} src={flashbang} alt="Flash Assist" />;
              return (
                <Box key={i} data-testid="round-kill" sx={{ display: "flex", flexDirection: "row", alignItems: "center" }}>
                  <Typography>
                    {`${new Date(event.eventtime * 1000).toISOString().substr(14, 5)}: `}
                    <span style={{ color: steamidTeam === "team1" ? "#90caf9" : "orange" }}>{steamidUsername}</span>
                    {event.assister && flashAssister === event.assister ? (
                      <span style={{ color: assisterTeam === "team1" ? "#90caf9" : "orange" }}>
                        {" + "}
                        {flash}
                        {assisterUsername}{" "}
                      </span>
                    ) : (
                      <span style={{ color: assisterTeam === "team1" ? "#90caf9" : "orange" }}>
                        {event.assister && ` + ${assisterUsername}`}{" "}
                      </span>
                    )}
                    {flashAssister && flashAssister !== event.assister && (
                      <span style={{ color: flashAssisterTeam === "team1" ? "#90caf9" : "orange" }}>
                        {" + "}
                        {flash}
                        {flashAssisterUsername}{" "}
                      </span>
                    )}
                  </Typography>
                  {WEAPONG_IMAGE[event.weapon] ? (
                    <img
                      height="20px"
                      style={{ transform: "scaleX(-1)", padding: "0 5px" }}
                      src={WEAPONG_IMAGE[event.weapon]}
                      alt={event.weapon}
                    />
                  ) : (
                    // A weapon without a picture: its name, rather than a broken picture
                    <Typography sx={{ px: "5px" }}>{event.weapon}</Typography>
                  )}
                  {event.headshot && <img height="20px" style={{ padding: "0 5px" }} src={headshot} alt="Headshot" />}
                  <Typography>
                    <span style={{ color: victimsteamidTeam === "team1" ? "#90caf9" : "orange" }}>
                      {victimsteamidUsername}
                    </span>
                  </Typography>
                </Box>
              );
            } else {
              return (
                <Typography key={i} data-testid="round-event">
                  {`${new Date(event.eventtime * 1000).toISOString().substr(14, 5)}: `}
                  <span style={{ color: steamidTeam === "team1" ? "#90caf9" : "orange" }}>{steamidUsername + " "}</span>
                  {eventNameDesc[event.eventtype] ? eventNameDesc[event.eventtype] : event.eventtype}
                </Typography>
              );
            }
          })}
    </Box>
  );
};

export default DetailPanel;

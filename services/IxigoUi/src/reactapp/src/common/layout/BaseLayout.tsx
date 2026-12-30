import { AppBar, Container, Tab, Tabs, Typography, useMediaQuery, useTheme } from "@mui/material";
import { Box } from "@mui/system";
import { useTranslation } from "react-i18next";
import DemFilesContent from "../../contents/dem-files/DemFilesContent";
import DiscordBotContent from "../../contents/discord-bot/DiscordBotContent";
import PlayersContent from "../../contents/players/PlayersContent";
import StatsContent from "../../contents/stats/StatsContent";
import ServerInfoContent from "../../contents/server-info/ServerInfoContent";
import Case from "../switch-case/Case";
import Switch from "../switch-case/Switch";
import { useNavigate, useParams } from "react-router-dom";
import { MAIN_TABS, UI_CONTEXT_PATH } from "../../lib/constants";
import Cs2ServerContent from "../../contents/cs2-server/Cs2ServerContent";
import { ForTheGroup, SessionMenu } from "../session";

const LANG_BASE_PATH = "page.home";

const BaseLayout = () => {
  const { t } = useTranslation();
  // The address alone says which tab is open. With a state of its own beside it, a click drew the tab's page before
  // the router had its address (a replay watched at once came back to the tab left before), and the browser's back
  // changed the address and not the page (IX-092)
  const { tabid: selectedTab = MAIN_TABS.DEMFILES } = useParams();
  const history = useNavigate();
  // Below md the seven tabs do not fit on one line: one row to swipe instead of three rows of tabs
  const theme = useTheme();
  const narrow = useMediaQuery(theme.breakpoints.down("md"), { noSsr: true });

  const handleChange = (event: React.SyntheticEvent, newValue: string) => {
    const newPath = `${UI_CONTEXT_PATH}/${newValue}`;
    history(newPath);
  };

  return (
    <>
      <AppBar position="sticky">
        <Box padding={"8px 16px"} sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2 }}>
          {/* Whole beside the button on a phone too, its line as tall as on a PC: the page below must not move when the
              button comes */}
          <Typography variant="h5" noWrap sx={{ fontSize: { xs: "1.1rem", sm: "1.5rem" }, lineHeight: "2.001rem" }}>
            {t(`${LANG_BASE_PATH}.title`)}
          </Typography>
          <SessionMenu />
        </Box>
      </AppBar>
      <Box sx={{ borderBottom: 1, borderColor: "divider" }}>
        <Tabs
          value={selectedTab}
          onChange={handleChange}
          aria-label="basic tabs example"
          centered={!narrow}
          variant={narrow ? "scrollable" : "standard"}
          scrollButtons={narrow ? "auto" : false}
          allowScrollButtonsMobile
        >
          <Tab label={t(`${LANG_BASE_PATH}.tabs.${MAIN_TABS.DEMFILES}`)} value={MAIN_TABS.DEMFILES} />
          <Tab label={t(`${LANG_BASE_PATH}.tabs.${MAIN_TABS.TEAMS}`)} value={MAIN_TABS.TEAMS} />
          <Tab label={t(`${LANG_BASE_PATH}.tabs.${MAIN_TABS.STATS}`)} value={MAIN_TABS.STATS} />
          <Tab label={t(`${LANG_BASE_PATH}.tabs.${MAIN_TABS.DISCORDBOT}`)} value={MAIN_TABS.DISCORDBOT} />
          <Tab label={t(`${LANG_BASE_PATH}.tabs.${MAIN_TABS.JOINUS}`)} value={MAIN_TABS.JOINUS} />
          <Tab label={t(`${LANG_BASE_PATH}.tabs.${MAIN_TABS.CS2SERVER}`)} value={MAIN_TABS.CS2SERVER} />
        </Tabs>
      </Box>

      <Container>
        <Box sx={{ m: "2rem" }} />
        <Switch value={selectedTab}>
          <Case case={MAIN_TABS.DEMFILES}>
            <DemFilesContent />
          </Case>
          <Case case={MAIN_TABS.TEAMS}>
            <PlayersContent />
          </Case>
          <Case case={MAIN_TABS.STATS}>
            <StatsContent />
          </Case>
          <Case case={MAIN_TABS.DISCORDBOT}>
            <ForTheGroup>
              <DiscordBotContent />
            </ForTheGroup>
          </Case>
          <Case case={MAIN_TABS.JOINUS}>
            <ServerInfoContent />
          </Case>
          <Case case={MAIN_TABS.CS2SERVER}>
            <Cs2ServerContent />
          </Case>
        </Switch>
      </Container>
    </>
  );
};

export default BaseLayout;

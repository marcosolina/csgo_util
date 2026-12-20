import { IRconCommandProps } from "./interfaces";
import { useRconContentProvider } from "./useRconContentProvider";
import { styled } from "@mui/material/styles";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import { UI_CONTEXT_PATH } from "../../lib/constants";
import { QueryStatus } from "../../lib/http-requests";

const ImageButton = styled(ButtonBase)(({ theme }) => ({
  position: "relative",
  height: 200,
  [theme.breakpoints.down("sm")]: {
    width: "100% !important", // Overrides inline-style
    height: 100,
  },
  "&:hover, &.Mui-focusVisible": {
    zIndex: 1,
    "& .MuiImageBackdrop-root": {
      opacity: 0.15,
    },
    "& .MuiImageMarked-root": {
      opacity: 0,
    },
    "& .MuiTypography-root": {
      border: "4px solid currentColor",
    },
  },
}));

const ImageSrc = styled("span")({
  position: "absolute",
  left: 0,
  right: 0,
  top: 0,
  bottom: 0,
  backgroundSize: "cover",
  backgroundPosition: "center 40%",
});

const Image = styled("span")(({ theme }) => ({
  position: "absolute",
  left: 0,
  right: 0,
  top: 0,
  bottom: 0,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  color: theme.palette.common.white,
}));

const ImageBackdrop = styled("span")(({ theme }) => ({
  position: "absolute",
  left: 0,
  right: 0,
  top: 0,
  bottom: 0,
  backgroundColor: theme.palette.common.black,
  opacity: 0.4,
  transition: theme.transitions.create("opacity"),
}));

const ImageMarked = styled("span")(({ theme }) => ({
  height: 3,
  width: 18,
  backgroundColor: theme.palette.common.white,
  position: "absolute",
  bottom: -2,
  left: "calc(50% - 9px)",
  transition: theme.transitions.create("opacity"),
}));

const RconCommand: React.FC<IRconCommandProps> = (props) => {
  const { setRequest, sendCommand, queryState, password } = useRconContentProvider();
  // One command at a time: the tiles wait while the game server answers (up to 15 s when it is off), and until the
  // RCON password is typed (rcon-api refuses a command without it)
  const waiting = queryState === QueryStatus.loading;
  const off = waiting || !password;

  // Every tile goes to rcon-api; the request stays in the provider, so the page knows which command answered
  const clickHandler = () => {
    const newRequest = { rcon_command: props.cmd };
    setRequest(newRequest);
    sendCommand(newRequest);
  };

  return (
    <ImageButton
      focusRipple
      disabled={off}
      aria-busy={waiting}
      onClick={clickHandler}
      data-testid="rcon-command"
      data-command={props.cmd}
      style={{
        width: "100%",
        opacity: off ? 0.5 : 1, // dimmed while a command waits or the password is missing, so a tap that does nothing says why
        transition: "opacity 150ms",
      }}
    >
      {props.image && <ImageSrc style={{ backgroundImage: `url(${UI_CONTEXT_PATH}${props.image})` }} />}
      <ImageBackdrop className="MuiImageBackdrop-root" />
      <Image>
        <>
          <Typography
            component="span"
            variant="subtitle1"
            color="inherit"
            sx={{
              position: "relative",
              p: 4,
              pt: 2,
              pb: (theme) => `calc(${theme.spacing(1)} + 6px)`,
            }}
          >
            {props.label}
            <ImageMarked className="MuiImageMarked-root" />
          </Typography>
          {props.icon}
        </>
      </Image>
    </ImageButton>
  );
};

export default RconCommand;

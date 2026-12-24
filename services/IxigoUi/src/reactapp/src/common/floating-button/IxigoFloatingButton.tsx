import { Box, CircularProgress, Fab, GlobalStyles, Theme, Tooltip } from "@mui/material";
import React from "react";
import { IxigoFloatingButtonColor, IxigoFloatingButtonFixedPosition, IxigoFloatingButtonProps } from ".";
import SaveIcon from "@mui/icons-material/Save";
import { DEFAULT_SPACING } from "../../lib/constants";

/** On an upright phone the messages take the whole width of the page's bottom, the button's place: they stay above it, at once */
const messagesAboveTheButton = (theme: Theme) => ({
  [theme.breakpoints.down("sm")]: { "body .SnackbarContainer-root.SnackbarContainer-bottom": { bottom: 82, transition: "none" } },
});

const IxigoFloatingButton: React.FC<IxigoFloatingButtonProps> = (props) => {
  const color = props.color ? props.color : IxigoFloatingButtonColor.primary;
  let fixedPosition = {};
  switch (props.fixedPosition) {
    case IxigoFloatingButtonFixedPosition.bottomLeft:
      fixedPosition = {
        position: "fixed",
        bottom: DEFAULT_SPACING,
        left: DEFAULT_SPACING,
        marginLeft: DEFAULT_SPACING,
        marginBottom: DEFAULT_SPACING,
      };
      break;
    case IxigoFloatingButtonFixedPosition.topLeft:
      fixedPosition = {
        position: "fixed",
        top: DEFAULT_SPACING,
        left: DEFAULT_SPACING,
        marginLeft: DEFAULT_SPACING,
        marginTop: DEFAULT_SPACING,
      };
      break;
    case IxigoFloatingButtonFixedPosition.topRight:
      fixedPosition = {
        position: "fixed",
        top: DEFAULT_SPACING,
        right: DEFAULT_SPACING,
        marginRight: DEFAULT_SPACING,
        marginTop: DEFAULT_SPACING,
      };
      break;
    case IxigoFloatingButtonFixedPosition.bottomRight:
    default:
      fixedPosition = {
        position: "fixed",
        bottom: DEFAULT_SPACING,
        right: DEFAULT_SPACING,
        marginRight: DEFAULT_SPACING,
        marginBottom: DEFAULT_SPACING,
      };
      break;
  }

  const atBottom = props.fixedPosition !== IxigoFloatingButtonFixedPosition.topLeft && props.fixedPosition !== IxigoFloatingButtonFixedPosition.topRight;

  return (
    <>
      {/* The button floats over the page: this empty space, at the end of the page's content, lets the
          last items scroll above it instead of staying under it */}
      {atBottom && <Box aria-hidden sx={{ height: 96 }} />}
      {atBottom && <GlobalStyles styles={messagesAboveTheButton} />}
      {props.loading ? (
        <CircularProgress color={color} sx={{ ...fixedPosition }} />
      ) : (
        <Tooltip title={props.tooltip}>
          <Fab color={color} sx={{ ...fixedPosition }} onClick={props.onClick}>
            {props.icon || <SaveIcon />}
          </Fab>
        </Tooltip>
      )}
    </>
  );
};

export default IxigoFloatingButton;

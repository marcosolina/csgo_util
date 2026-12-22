import { Link as RouterLink } from 'react-router-dom';
import MuiLink from '@mui/material/Link';
import { useOptionalPageMemory } from "../material-table/page-memory";
import { ITableLinkProps } from "./interfaces";

/** A click that opens a new tab or window, or downloads: the page stays */
const opensElsewhere = (event: React.MouseEvent) => event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;

const TableLink: React.FC<ITableLinkProps> = ({ text, to, color="white" }) => {
  const memory = useOptionalPageMemory();
  return (
    <MuiLink
      component={RouterLink}
      to={to}
      onClick={(event: React.MouseEvent<HTMLAnchorElement>) => {
        if (!opensElsewhere(event)) memory?.remember(event.currentTarget);
      }}
      sx={{
        color: color,
        fontWeight: "bold",
        textDecoration: "none",
        cursor: "pointer",
        "&:hover": {
          textDecoration: "underline",
        },
      }}
    >
      {text}
    </MuiLink>
  );
};

export default TableLink;

import { LoadingButton } from "@mui/lab";
import { IDownloadDemFileButtonProps } from ".";
import CloudDownloadIcon from "@mui/icons-material/CloudDownload";
import { useDownloads } from "./downloads";

const DownloadDemFileButton: React.FC<IDownloadDemFileButtonProps> = ({ fileName }) => {
  const { running, download } = useDownloads();
  return (
    <LoadingButton variant="text" loading={running.has(fileName)} onClick={() => download(fileName)}>
      <CloudDownloadIcon />
    </LoadingButton>
  );
};

export default DownloadDemFileButton;

import { ReactNode } from "react";
import { Card, CardContent, Typography } from "@mui/material";

interface INoticeProps {
  title: ReactNode;
  text: ReactNode;
  testId: string;
  /** What the person can do about it, as a button */
  children?: ReactNode;
}

/** In a page's place, when there is nothing of it to show: why, and what to do */
const Notice = ({ title, text, testId, children }: INoticeProps) => (
  <Card sx={{ maxWidth: 560, mx: "auto" }} data-testid={testId}>
    <CardContent sx={{ textAlign: "center" }}>
      <Typography variant="h6" gutterBottom>
        {title}
      </Typography>
      <Typography color="text.secondary" paragraph>
        {text}
      </Typography>
      {children}
    </CardContent>
  </Card>
);

export default Notice;

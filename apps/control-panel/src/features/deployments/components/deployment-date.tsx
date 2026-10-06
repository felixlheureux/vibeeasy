import { format } from "date-fns";
export function DeploymentDate({ value }: { value: string }) {
  return <time dateTime={value}>{format(new Date(value), "PPp")}</time>;
}

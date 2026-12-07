import { format } from "date-fns"

export default function formatDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : format(date, "dd-MM-yyyy hh:mm a")
}

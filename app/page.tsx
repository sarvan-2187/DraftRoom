import Dashboard from "./ui/Dashboard";
import skills from "@/lib/skills.generated.json";

export default function Page() {
  return <Dashboard skills={skills} />;
}

import { createRoot } from "react-dom/client";
import { LaunchReview } from "./launch-review";
import { useSiteLocale } from "./site-language";

function StandaloneLaunch() {
  const { locale, choose } = useSiteLocale("launchTitle");
  return <LaunchReview locale={locale} choose={choose} />;
}

createRoot(document.getElementById("launch-review")!).render(<StandaloneLaunch />);

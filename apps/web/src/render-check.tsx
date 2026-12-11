import { createRoot } from "react-dom/client";
import { ExperimentReview } from "./experiment-review";
import { useSiteLocale } from "./site-language";

function RenderReview() {
  const { locale, choose } = useSiteLocale("renderTitle");
  return <ExperimentReview locale={locale} choose={choose} />;
}

createRoot(document.getElementById("render-review")!).render(<RenderReview />);

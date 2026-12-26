import { SearchForm } from "@/components/SearchForm";
import { Trans } from "@/components/Trans";

export default function Home() {
  return (
    <>
      <h1 className="font-display text-4xl font-bold leading-none sm:text-5xl">
        <Trans text="Missed your train?" />
      </h1>
      <p className="mb-6 mt-2 text-lg">
        <Trans text="Here's how you can still get there." />
      </p>
      <SearchForm />
    </>
  );
}

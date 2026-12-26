import { SearchForm } from "@/components/SearchForm";

export default function Home() {
  return (
    <>
      <h1 className="font-display text-4xl font-bold leading-none sm:text-5xl">
        Missed your train?
      </h1>
      <p className="mb-6 mt-2 text-lg">Here&apos;s how you can still get there.</p>
      <SearchForm />
    </>
  );
}

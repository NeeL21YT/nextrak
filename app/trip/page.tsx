import type { Metadata } from "next";
import { Suspense } from "react";
import { TripResult, TripLoading } from "@/components/TripResult";

export const metadata: Metadata = {
  title: "Your options",
};

export default function TripPage() {
  return (
    <Suspense fallback={<TripLoading />}>
      <TripResult />
    </Suspense>
  );
}

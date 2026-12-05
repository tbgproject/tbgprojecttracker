import type { Metadata } from "next";
import { MyWork } from "@/components/my-work/my-work";

export const metadata: Metadata = { title: "My Work" };

export default function MyWorkPage() {
  return <MyWork />;
}

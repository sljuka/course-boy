import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import type { KeptOnlineBy, SeederInfo } from "@/lib/seeders";

// "My seeders" (SLJ-188). A seeder's state changes when it comes online, sends
// its status or answers a request; main says so ("seeders:changed") and the
// queries are read again (useRefreshOnSeedersChange, mounted once in App).
const listKey = ["seeders", "list"];
const keptKey = (target: { courseId: string } | { programId: string }) => [
  "seeders",
  "kept-online-by",
  "courseId" in target ? `course:${target.courseId}` : `program:${target.programId}`,
];

export function useSeedersQuery() {
  return useQuery<SeederInfo[]>({ queryKey: listKey, queryFn: () => window.seeders.list() });
}

// How the teacher's seeders have one of their courses or programs; empty when
// there are none (or it isn't published).
export function useKeptOnlineByQuery(target: { courseId: string } | { programId: string }) {
  return useQuery<KeptOnlineBy[]>({ queryKey: keptKey(target), queryFn: () => window.seeders.keptOnlineBy(target) });
}

function useInvalidateSeeders() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: ["seeders"] });
}

export function useAddSeederMutation() {
  const invalidate = useInvalidateSeeders();
  return useMutation<{ key: string }, Error, { name: string; pairingCode: string }>({
    mutationFn: ({ name, pairingCode }) => window.seeders.add(pairingCode, name),
    onSuccess: invalidate,
  });
}

export function useRemoveSeederMutation() {
  const invalidate = useInvalidateSeeders();
  return useMutation<void, Error, string>({
    mutationFn: (key) => window.seeders.remove(key),
    onSuccess: invalidate,
  });
}

export function useRefreshOnSeedersChange() {
  const client = useQueryClient();
  useEffect(() => window.seeders.onChanged(() => void client.invalidateQueries({ queryKey: ["seeders"] })), [client]);
}

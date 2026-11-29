import { useQuery } from '@tanstack/react-query';
import { getDirectory, getGroups } from '../services/api';
import { DirectoryUser, Group } from '../types';

export function useGroups() {
  const query = useQuery({ queryKey: ['groups'], queryFn: getGroups });
  const groups: Group[] = query.data ?? [];
  const byId = new Map(groups.map((g) => [g.id, g]));
  return { ...query, groups, groupName: (id?: string | null) => (id ? byId.get(id)?.name : undefined) };
}

export function useDirectory() {
  const query = useQuery({ queryKey: ['directory'], queryFn: getDirectory });
  const people: DirectoryUser[] = query.data ?? [];
  const byId = new Map(people.map((p) => [p.id, p]));
  return {
    ...query,
    people,
    personName: (id?: string | null) => (id ? byId.get(id)?.name : undefined),
    membersOf: (groupId?: string | null) =>
      groupId ? people.filter((p) => p.group_ids.includes(groupId)) : [],
  };
}

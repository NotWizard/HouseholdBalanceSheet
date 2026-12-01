import { membersCopy } from '../content/membersCopy';
import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, UsersRound } from 'lucide-react';

import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { PageHeader } from '../components/layout/PageHeader';
import { invalidateMemberHoldingRelatedQueries, invalidateMemberQueries, queryKeys } from '../services/holdingRelatedQueries';
import { createMember, deleteMember, fetchMembers } from '../services/members';
import { formatError } from '../utils/formatError';
import { formCopy } from '../content/forms';

export function MembersPage() {
  const queryClient = useQueryClient();
  const [newMemberName, setNewMemberName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const createPending = useRef(false);
  const nameInput = useRef<HTMLInputElement>(null);

  const membersQuery = useQuery({
    queryKey: queryKeys.members.all(),
    queryFn: fetchMembers,
    staleTime: 5 * 60_000,
  });
  const members = membersQuery.data ?? [];
  const membersUnavailable = membersQuery.isError && !membersQuery.data;
  const membersErrorMessage = membersQuery.isError ? formatError(membersQuery.error) : '';

  const createMutation = useMutation({
    mutationFn: createMember,
    onSuccess: async (_member, name) => {
      setError(null);
      setNewMemberName('');
      setNotice(formCopy.memberCreated(name));
      await invalidateMemberQueries(queryClient);
    },
    onError: (err) => setError(formatError(err)),
    onSettled: () => { createPending.current = false; },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteMember,
    onSuccess: async () => {
      setError(null);
      setNotice(formCopy.memberDeleted);
      await invalidateMemberHoldingRelatedQueries(queryClient);
    },
    onError: (err) => setError(formatError(err)),
  });

  const handleCreate = () => {
    if (createPending.current) return;
    setNotice('');
    const value = newMemberName.trim();
    if (!value) {
      setError(formCopy.emptyMemberName);
      nameInput.current?.focus();
      return;
    }
    createPending.current = true;
    setError(null);
    createMutation.mutate(value);
  };

  const handleDelete = (memberId: number, memberName: string) => {
    if (!window.confirm(membersCopy.confirmDelete(memberName))) return;
    deleteMutation.mutate(memberId);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={membersCopy.title}
        description={membersCopy.description}
      />

      <Card className="max-w-3xl">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">{membersCopy.createSection}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={(event) => { event.preventDefault(); handleCreate(); }}>
            <label htmlFor="member-name" className="mb-1 block text-sm">{formCopy.memberName}</label>
            <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id="member-name"
              ref={nameInput}
              maxLength={100}
              disabled={createMutation.isPending}
              aria-invalid={error === formCopy.emptyMemberName}
              aria-describedby={error === formCopy.emptyMemberName ? 'member-error' : undefined}
              value={newMemberName}
              onChange={(event) => { setNewMemberName(event.target.value); setError(null); setNotice(''); }}
              placeholder={membersCopy.namePlaceholder}
              className="sm:max-w-xs"
            />
            <Button type="submit" disabled={createMutation.isPending} aria-busy={createMutation.isPending}>
              <Plus className="mr-2 h-4 w-4" />{membersCopy.add}</Button>
            </div>
          </form>
          {error ? <p id="member-error" role="alert" className="mt-3 text-sm text-destructive">{error}</p> : null}
          <p role="status" className="text-sm text-muted-foreground">{notice}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">{membersCopy.list}</CardTitle>
        </CardHeader>
        <CardContent>
          {membersQuery.isError ? (
            <div className="mb-3 rounded-xl border border-negative/30 bg-negative-tint/60 p-3 text-sm text-negative">
              <p className="font-medium">{membersUnavailable ? membersCopy.loadFailed : membersCopy.refreshFailed}</p>
              <p className="mt-1 text-xs text-negative">
                {membersUnavailable ? membersErrorMessage : membersCopy.cached(membersErrorMessage)}
              </p>
              <Button type="button" variant="outline" size="sm" disabled={membersQuery.isFetching} onClick={() => void membersQuery.refetch()}>{formCopy.retry}</Button>
            </div>
          ) : null}

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{membersCopy.name}</TableHead>
                <TableHead className="text-right">{membersCopy.actions}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {membersUnavailable ? (
                <TableRow>
                  <TableCell colSpan={2} className="py-8 text-center text-negative">{membersCopy.loadRetry}</TableCell>
                </TableRow>
              ) : (
                members.map((member) => (
                  <TableRow key={member.id}>
                    <TableCell className="font-medium">{member.name}</TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon" disabled={deleteMutation.isPending} onClick={() => handleDelete(member.id, member.name)} aria-label={membersCopy.deleteLabel(member.name)}>
                        <Trash2 className="h-4 w-4 text-negative" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
              {!membersQuery.isError && (membersQuery.data ?? []).length === 0 ? (
                <TableRow>
                  <TableCell colSpan={2} className="py-8 text-center text-muted-foreground">
                    <UsersRound className="mx-auto mb-2 h-5 w-5" />
                    <span role="status">{membersQuery.isPending ? formCopy.loadingMembers : membersCopy.empty}</span>
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

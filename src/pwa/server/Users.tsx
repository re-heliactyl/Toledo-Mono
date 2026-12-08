import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Plus, Trash2, UserRound } from 'lucide-react';
import { useAction } from '../hooks';
import { Screen } from '../nav/Screen';
import { ConfirmSheet, PromptSheet } from '../nav/Sheet';
import { BarButton, EmptyPanel, RowAction, Section, SkeletonPanel } from '../ui';
import { addSubuser, fetchSubusers, removeSubuser, type Subuser } from './api';
import { serverKey, useServerDetail, useServerId } from './shared';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ServerUsers() {
  const id = useServerId();
  const key = serverKey(id, 'users');
  const { data: server } = useServerDetail(id);
  const { data, isError } = useQuery({ queryKey: key, queryFn: () => fetchSubusers(id) });
  const [inviting, setInviting] = useState(false);
  const [toRemove, setToRemove] = useState<Subuser | null>(null);
  const owner = server?.isOwner === true;

  const add = useAction((email: string) => addSubuser(id, email), { success: 'Access granted', error: 'Failed to add this user', invalidate: [key] });
  const remove = useAction((userId: string) => removeSubuser(id, userId), { success: 'Access removed', error: 'Failed to remove this user', invalidate: [key] });

  return (
    <Screen
      title="Users"
      back={`/server/${encodeURIComponent(id)}`}
      subtitle="People who can manage this server with you"
      actions={
        owner ? (
          <BarButton label="Add user" onClick={() => setInviting(true)}>
            <Plus size={21} />
          </BarButton>
        ) : undefined
      }
    >
      <Section>
        {!data ? (
          isError ? <EmptyPanel title="Couldn't load users" text="Pull down to try again." /> : <SkeletonPanel rows={2} />
        ) : data.length === 0 ? (
          <EmptyPanel title="Only you" text={owner ? 'Add a friend by email to let them manage this server.' : 'No one else has access.'} />
        ) : (
          <div className="app-panel">
            {data.map((user) => (
              <div key={user.id} className="app-row">
                <span className="app-row-icon">
                  <UserRound size={16} />
                </span>
                <div className="app-row-main">
                  <div className="app-row-name">{user.username || user.email}</div>
                  <div className="app-row-meta">
                    {user.email} · {user.permissions} permission{user.permissions === 1 ? '' : 's'}
                  </div>
                </div>
                {owner && (
                  <RowAction label={`Remove ${user.email}`} destructive onClick={() => setToRemove(user)}>
                    <Trash2 size={16} />
                  </RowAction>
                )}
              </div>
            ))}
          </div>
        )}
      </Section>

      <PromptSheet
        open={inviting}
        onClose={() => setInviting(false)}
        title="Add a user"
        label="Email address"
        placeholder="friend@example.com"
        hint="They need an account on this panel."
        inputMode="email"
        confirmLabel="Add user"
        validate={(value) => (EMAIL.test(value) ? null : 'Enter a valid email address')}
        onConfirm={(email) => add.mutateAsync(email)}
      />

      <ConfirmSheet
        open={toRemove !== null}
        onClose={() => setToRemove(null)}
        title={`Remove ${toRemove?.email ?? 'this user'}?`}
        message="They immediately lose access to this server."
        confirmLabel="Remove"
        destructive
        onConfirm={() => (toRemove ? remove.mutateAsync(toRemove.id) : undefined)}
      />
    </Screen>
  );
}

import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LoaderCircle } from 'lucide-react';
import { useAction } from '../hooks';
import { Screen } from '../nav/Screen';
import { ConfirmSheet } from '../nav/Sheet';
import { useIsTopScreen, useStack } from '../nav/Stack';
import { EmptyPanel, Loading } from '../ui';
import { parentPath, readFile, writeFile } from './api';
import { serverKey, useServerId } from './shared';

export function FileEditor() {
  const id = useServerId();
  const [params] = useSearchParams();
  const file = params.get('file') ?? '';
  const name = file.split('/').pop() || 'File';
  const stack = useStack();
  const isTop = useIsTopScreen();
  const queryClient = useQueryClient();
  const [keyboardOffset, setKeyboardOffset] = useState(0);
  const folder = `/server/${encodeURIComponent(id)}/files?path=${encodeURIComponent(parentPath(file))}`;

  const { data, isError } = useQuery({
    queryKey: serverKey(id, 'file', file),
    queryFn: () => readFile(id, file),
    staleTime: 0,
    gcTime: 0,
  });

  const [text, setText] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  useEffect(() => {
    if (data !== undefined && text === null) setText(data);
  }, [data, text]);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv || !isTop) {
      setKeyboardOffset(0);
      return;
    }
    const onResize = () => {
      const rawKeyboard = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      const tabbarHeight = document.querySelector<HTMLElement>('.app-tabbar')?.getBoundingClientRect().height ?? 52;
      setKeyboardOffset(rawKeyboard > 0 ? Math.max(0, rawKeyboard - tabbarHeight) : 0);
    };
    onResize();
    vv.addEventListener('resize', onResize);
    vv.addEventListener('scroll', onResize);
    return () => {
      vv.removeEventListener('resize', onResize);
      vv.removeEventListener('scroll', onResize);
      setKeyboardOffset(0);
    };
  }, [isTop]);

  const dirty = text !== null && data !== undefined && text !== data;
  useEffect(() => {
    stack.setSwipeBlocked(dirty);
    return () => stack.setSwipeBlocked(false);
  }, [dirty, stack]);

  const save = useAction(() => writeFile(id, file, text ?? ''), {
    success: 'Saved',
    error: 'Failed to save the file',
    onSuccess: () => {
      queryClient.setQueryData(serverKey(id, 'file', file), text ?? '');
      void queryClient.invalidateQueries({ queryKey: serverKey(id, 'files') });
    },
  });

  return (
    <Screen
      title={dirty ? `${name} •` : name}
      back={folder}
      fill
      onBack={dirty ? () => setConfirmLeave(true) : undefined}
      actions={
        <button className="app-navbar-text app-navbar-text--strong" disabled={!dirty || save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? <LoaderCircle size={16} className="app-spin" /> : 'Save'}
        </button>
      }
    >
      {isError ? (
        <div style={{ padding: 16 }}>
          <EmptyPanel title="Couldn't open this file" text="It may be binary, too large, or no longer exist." />
        </div>
      ) : text === null ? (
        <Loading />
      ) : (
        <textarea
          className="app-editor"
          style={keyboardOffset > 0 ? { marginBottom: keyboardOffset } : undefined}
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          wrap="off"
        />
      )}

      <ConfirmSheet
        open={confirmLeave}
        onClose={() => setConfirmLeave(false)}
        title="Discard changes?"
        message={`Your edits to ${name} haven't been saved.`}
        confirmLabel="Discard"
        destructive
        onConfirm={() => {
          stack.setSwipeBlocked(false);
          stack.back(folder);
        }}
      />
    </Screen>
  );
}

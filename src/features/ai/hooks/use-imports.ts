'use client';

import { useMutation } from '@tanstack/react-query';
import { useCallback, useState } from 'react';

import { importPdf } from '@/features/ai/lib/import-pdf';
import { encryptFile } from '@/features/dossiers/lib/file-crypto';
import { useTRPC } from '@/trpc/client';

/** A document joined in the composer: being made ready, ready (its import's id), or refused. */
export type JoinedFile = { key: string; name: string; image: boolean; status: 'working' | 'ready' | 'failed'; importId?: string; error?: string };

let next = 0;

/**
 * Documents joined to an Outil IA (#196): each becomes a PDF under the import
 * limits in the browser, is encrypted there and sent to the Account's import
 * folder; the server checks and records it (`ai.addImport`). `ids` are the
 * imports ready to send.
 */
export function useImports({ max }: { max: number }) {
  const trpc = useTRPC();
  const prepare = useMutation(trpc.ai.prepareImport.mutationOptions());
  const add = useMutation(trpc.ai.addImport.mutationOptions());
  const [files, setFiles] = useState<JoinedFile[]>([]);

  const update = (key: string, patch: Partial<JoinedFile>) => setFiles((list) => list.map((file) => (file.key === key ? { ...file, ...patch } : file)));

  const join = useCallback(
    async (picked: File[]) => {
      const room = Math.max(0, max - files.length);
      for (const file of picked.slice(0, room)) {
        const key = `f${++next}`;
        setFiles((list) => [...list, { key, name: file.name, image: !/\.pdf$/i.test(file.name) && file.type !== 'application/pdf', status: 'working' }]);
        try {
          const pdf = await importPdf(file);
          const { objectKey, uploadUrl } = await prepare.mutateAsync();
          const { ciphertext, key: fileKey, iv } = await encryptFile(pdf.buffer);
          const stored = await fetch(uploadUrl, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: ciphertext });
          if (!stored.ok) throw new Error('IMPORT_UNREADABLE');
          const { id } = await add.mutateAsync({ objectKey, key: fileKey, iv, fileName: file.name.slice(0, 200), contentType: 'application/pdf', size: pdf.byteLength });
          update(key, { status: 'ready', importId: id });
        } catch (error) {
          const code = error instanceof Error ? error.message : '';
          update(key, { status: 'failed', error: code.startsWith('IMPORT_') ? code : 'IMPORT_UNREADABLE' });
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [files.length, max],
  );

  const remove = (key: string) => setFiles((list) => list.filter((file) => file.key !== key));
  const clear = () => setFiles([]);
  const ids = files.flatMap((file) => (file.status === 'ready' && file.importId ? [file.importId] : []));
  const working = files.some((file) => file.status === 'working');

  return { files, ids, working, join, remove, clear };
}

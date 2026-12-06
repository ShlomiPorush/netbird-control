import { useMemo, useState } from 'react';
import { TagIcon, XIcon } from 'lucide-react';
import Button from '@nb/components/Button';
import HelpText from '@nb/components/HelpText';
import { Input } from '@nb/components/Input';
import { Label } from '@nb/components/Label';
import Paragraph from '@nb/components/Paragraph';
import { Textarea } from '@nb/components/Textarea';
import { usePeers } from '@/lib/queries';
import { useSavePeerMeta } from '@/lib/mutations';

const MAX_TAGS = 20;
const MAX_TAG_LENGTH = 40;
const MAX_NOTE_LENGTH = 2000;
const MAX_SUGGESTIONS = 6;
const SAVED_MESSAGE_MS = 2000;

type Props = {
  peerId: string;
  tags: string[];
  note: string;
  editable: boolean;
};

export function PeerNotesTags({ peerId, tags: savedTags, note: savedNote, editable }: Props) {
  if (!editable && !savedTags.length && !savedNote) return null;
  return (
    <div>
      <Label as="div">Notes & Tags</Label>
      <HelpText>Operational metadata stored in this app - whose device it is, why it exists.</HelpText>
      {editable ? (
        <PeerNotesTagsEditor peerId={peerId} savedTags={savedTags} savedNote={savedNote} />
      ) : (
        <div className="flex flex-col gap-3 rounded-md border border-nb-gray-700 dark:border-nb-gray-900 bg-nb-gray-940 px-4 py-3">
          {savedTags.length > 0 && <TagList tags={savedTags} />}
          {savedNote && <Paragraph className="text-sm whitespace-pre-wrap break-words">{savedNote}</Paragraph>}
        </div>
      )}
    </div>
  );
}

function TagList({ tags, onRemove, disabled = false }: { tags: string[]; onRemove?: (tag: string) => void; disabled?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {tags.map((tag) => (
        <span key={tag} className="inline-flex max-w-full items-center gap-1 rounded-md border border-nb-gray-800 dark:border-nb-gray-900 bg-nb-gray-930 px-2 py-0.5 text-xs text-nb-gray-200">
          <TagIcon size={11} className="shrink-0 text-nb-gray-400" />
          <span className="truncate">{tag}</span>
          {onRemove && (
            <button type="button" onClick={() => onRemove(tag)} disabled={disabled} title="Remove tag" className="shrink-0 text-nb-gray-400 hover:text-red-500 disabled:pointer-events-none disabled:opacity-50">
              <XIcon size={12} />
            </button>
          )}
        </span>
      ))}
    </div>
  );
}

function PeerNotesTagsEditor({ peerId, savedTags, savedNote }: { peerId: string; savedTags: string[]; savedNote: string }) {
  const save = useSavePeerMeta();
  const { data: peers } = usePeers();
  const [draftTags, setDraftTags] = useState<string[] | null>(null);
  const [draftNote, setDraftNote] = useState<string | null>(null);
  const tags = draftTags ?? savedTags;
  const note = draftNote ?? savedNote;
  const sameTags = (a: string[], b: string[]) => JSON.stringify(a) === JSON.stringify(b);
  const setTags = (update: (current: string[]) => string[]) => setDraftTags((current) => {
    const next = update(current ?? savedTags);
    return sameTags(next, savedTags) ? null : next;
  });
  const [tagInput, setTagInput] = useState('');
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  const knownTags = useMemo(() => {
    const all = new Set<string>();
    for (const peer of peers ?? []) for (const tag of peer.tags ?? []) all.add(tag);
    return [...all].sort((a, b) => a.localeCompare(b));
  }, [peers]);

  const saving = save.isPending;
  const full = tags.length >= MAX_TAGS;
  const query = tagInput.trim().toLowerCase();
  const suggestions = full
    ? []
    : knownTags.filter((tag) => !tags.includes(tag) && (!query || tag.toLowerCase().includes(query))).slice(0, MAX_SUGGESTIONS);
  const tagsChanged = draftTags !== null && JSON.stringify(draftTags) !== JSON.stringify(savedTags);
  const noteChanged = draftNote !== null && draftNote !== savedNote;
  const dirty = tagsChanged || noteChanged;

  const addTag = (raw: string) => {
    const tag = raw.trim();
    setTagInput('');
    if (!tag || tags.includes(tag) || full) return;
    setTags((current) => [...current, tag]);
  };

  const onSave = async () => {
    setError('');
    try {
      await save.mutateAsync({ id: peerId, ...(noteChanged ? { note: draftNote } : {}), ...(tagsChanged ? { tags: draftTags } : {}) });
      setDraftTags(null);
      setDraftNote(null);
      setSaved(true);
      setTimeout(() => setSaved(false), SAVED_MESSAGE_MS);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {tags.length > 0 && <TagList tags={tags} disabled={saving} onRemove={(tag) => setTags((current) => current.filter((t) => t !== tag))} />}
      <div>
        <Input
          value={tagInput}
          maxLength={MAX_TAG_LENGTH}
          disabled={full || saving}
          onChange={(e) => setTagInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addTag(tagInput);
            }
          }}
          placeholder={full ? `Up to ${MAX_TAGS} tags` : 'Add a tag and press Enter...'}
          aria-label="Add a tag"
        />
        <HelpText margin={false} className="mt-1.5">
          Up to {MAX_TAGS} tags of {MAX_TAG_LENGTH} characters each.
        </HelpText>
      </div>
      {suggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-nb-gray-400">Existing:</span>
          {suggestions.map((tag) => (
            <button key={tag} type="button" onClick={() => addTag(tag)} disabled={saving}
              className="max-w-full truncate rounded-md border border-dashed border-nb-gray-700 px-2 py-0.5 text-xs text-nb-gray-400 hover:text-netbird hover:border-netbird transition-colors disabled:pointer-events-none disabled:opacity-50">
              + {tag}
            </button>
          ))}
        </div>
      )}
      <div>
        <Textarea
          value={note}
          maxLength={MAX_NOTE_LENGTH}
          disabled={saving}
          onChange={(e) => setDraftNote(e.target.value === savedNote ? null : e.target.value)}
          rows={3}
          placeholder="Free-form note - e.g. client X's server, loaner laptop until August..."
          aria-label="Note"
        />
        <HelpText margin={false} className="mt-1.5">
          {note.length} / {MAX_NOTE_LENGTH} characters
        </HelpText>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" size="xs" onClick={onSave} disabled={!dirty || saving}>
          {saving ? 'Saving...' : 'Save'}
        </Button>
        {saved && <span className="text-sm text-green-600 dark:text-green-500">Saved</span>}
        {error && <span className="text-sm text-red-500">{error}</span>}
      </div>
    </div>
  );
}

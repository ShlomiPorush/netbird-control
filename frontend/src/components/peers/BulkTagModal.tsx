import { useState } from 'react';
import { TagIcon, XIcon } from 'lucide-react';
import Button from '@nb/components/Button';
import HelpText from '@nb/components/HelpText';
import { Input } from '@nb/components/Input';
import { Label } from '@nb/components/Label';
import { Modal, ModalClose, ModalContent, ModalFooter } from '@nb/components/modal/Modal';
import ModalHeader from '@nb/components/modal/ModalHeader';
import Separator from '@nb/components/Separator';
import { useBulkTagPeers } from '@/lib/mutations';

const MAX_SUGGESTIONS = 8;

type Props = {
  ids: string[];
  suggestions: string[];
  onClose: () => void;
  onDone: () => void;
};

export function BulkTagModal({ ids, suggestions, onClose, onDone }: Props) {
  const bulkTag = useBulkTagPeers();
  const [tags, setTags] = useState<string[]>([]);
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const devices = `${ids.length} Device${ids.length === 1 ? '' : 's'}`;

  const addTag = (raw: string) => {
    const tag = raw.trim();
    setInput('');
    if (!tag || tags.includes(tag)) return;
    setTags((current) => [...current, tag]);
  };

  const query = input.trim().toLowerCase();
  const shownSuggestions = suggestions
    .filter((tag) => !tags.includes(tag) && (!query || tag.toLowerCase().includes(query)))
    .slice(0, MAX_SUGGESTIONS);

  const apply = async () => {
    setError('');
    try {
      await bulkTag.mutateAsync({ ids, tags });
      onDone();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <Modal open onOpenChange={(open) => !open && onClose()}>
      <ModalContent maxWidthClass="max-w-lg">
        <ModalHeader
          icon={<TagIcon size={18} />}
          title="Add Tags"
          description={`Tag ${ids.length} selected device${ids.length === 1 ? '' : 's'} - existing tags and notes are kept.`}
          color="netbird"
        />
        <Separator />
        <div className="px-8 py-6 flex flex-col gap-4">
          <div>
            <Label htmlFor="bulk-tag-input">Tags</Label>
            <HelpText>Tags are merged into each device&apos;s existing tags - nothing is removed.</HelpText>
            {tags.length > 0 && (
              <div className="mb-2 flex flex-wrap items-center gap-1.5">
                {tags.map((tag) => (
                  <span key={tag} className="inline-flex items-center gap-1 rounded-md border border-nb-gray-200 dark:border-nb-gray-800 bg-nb-gray-100 dark:bg-nb-gray-920 px-2 py-0.5 text-xs text-nb-gray-700 dark:text-nb-gray-200">
                    <TagIcon size={11} className="text-nb-gray-400" /> {tag}
                    <button type="button" onClick={() => setTags((current) => current.filter((t) => t !== tag))} title="Remove" className="text-nb-gray-400 hover:text-red-500">
                      <XIcon size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <Input
              id="bulk-tag-input"
              value={input}
              autoFocus
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addTag(input);
                }
              }}
              placeholder="Type a tag and press Enter..."
            />
          </div>
          {shownSuggestions.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-nb-gray-400">Existing:</span>
              {shownSuggestions.map((tag) => (
                <button key={tag} type="button" onClick={() => addTag(tag)}
                  className="rounded-md border border-dashed border-nb-gray-300 dark:border-nb-gray-700 px-2 py-0.5 text-xs text-nb-gray-500 hover:text-netbird hover:border-netbird transition-colors">
                  + {tag}
                </button>
              ))}
            </div>
          )}
          {error && <p className="text-sm text-red-500">{error}</p>}
        </div>
        <ModalFooter className="items-center">
          <div className="flex gap-3 w-full justify-end">
            <ModalClose asChild>
              <Button variant="secondary">Cancel</Button>
            </ModalClose>
            <Button variant="primary" onClick={apply} disabled={!tags.length || bulkTag.isPending}>
              {bulkTag.isPending ? 'Tagging...' : `Add To ${devices}`}
            </Button>
          </div>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

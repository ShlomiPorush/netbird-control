import type { ReactNode, Ref } from 'react';
import { ClipboardCheck } from 'lucide-react';
import Breadcrumbs from '@nb/components/Breadcrumbs';
import Paragraph from '@nb/components/Paragraph';

export function AccessPageHeader({ title, headingRef, children }: {
  title: string;
  headingRef?: Ref<HTMLHeadingElement>;
  children?: ReactNode;
}) {
  return (
    <div className="p-default py-6">
      <Breadcrumbs>
        <Breadcrumbs.Item href="/access" label="Access Management" icon={<ClipboardCheck size={13} />} />
        <Breadcrumbs.Item label={title} active />
      </Breadcrumbs>
      <h1 ref={headingRef}>{title}</h1>
      {children && <Paragraph>{children}</Paragraph>}
    </div>
  );
}

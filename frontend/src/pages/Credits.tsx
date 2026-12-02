import type { ReactNode } from 'react';
import { ExternalLinkIcon } from 'lucide-react';
import { linkVariants } from '@nb/components/InlineLink';
import Paragraph from '@nb/components/Paragraph';
import { cn } from '@nb/utils/helpers';
import { useSourceLink } from '@/components/layout/shellState';

interface Credit {
  name: string;
  url: string;
  use: string;
  notice: string;
  licenses: { label: string; href: string }[];
}

const CREDITS: Credit[] = [
  {
    name: 'NetBird Dashboard',
    url: 'https://github.com/netbirdio/dashboard',
    use: 'The design and much of the code of this interface. Full credit for the design goes to the NetBird project.',
    notice: '"NetBird" and its logo belong to their owner. NetBird Control is independent and not affiliated with NetBird.',
    licenses: [{ label: 'GNU AGPL v3.0', href: '/licenses/agpl-3.0.txt' }],
  },
  {
    name: 'Inter',
    url: 'https://github.com/rsms/inter',
    use: 'The interface font.',
    notice: 'Copyright (c) 2016 The Inter Project Authors.',
    licenses: [{ label: 'SIL Open Font License 1.1', href: '/licenses/inter.txt' }],
  },
  {
    name: 'flag-icons and Flagpedia',
    url: 'https://github.com/lipis/flag-icons',
    use: 'The country flags.',
    notice: 'flag-icons: Copyright (c) 2013 Panayiotis Lipiridis. Flagpedia (flagpedia.net): the flag images are in the public domain.',
    licenses: [{ label: 'MIT License', href: '/flags/LICENSE' }],
  },
  {
    name: 'Apache Guacamole',
    url: 'https://guacamole.apache.org',
    use: 'Remote desktop and SSH in the browser: the client library, the on-screen keyboard layout and stylesheet, and the guacd service that the Browser Gateway runs.',
    notice: 'Copyright 2020 The Apache Software Foundation.',
    licenses: [
      { label: 'Apache License 2.0', href: '/licenses/apache-2.0.txt' },
      { label: 'NOTICE', href: '/vendor/guacamole-common-js-1.6.0/NOTICE' },
    ],
  },
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-md border border-nb-gray-900 bg-nb-gray-940 p-5 min-w-0">
      <h2 className="text-lg font-medium text-nb-gray-100">{title}</h2>
      <div className="mt-2 flex flex-col gap-2 text-sm text-nb-gray-300 min-w-0">{children}</div>
    </section>
  );
}

function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={cn(linkVariants({ variant: 'default' }), 'break-all')}>
      {children}
      <ExternalLinkIcon size={12} className="shrink-0" />
    </a>
  );
}

export default function Credits() {
  const source = useSourceLink();
  return (
    <div className="p-default py-6 flex flex-col gap-6 max-w-4xl min-w-0">
      <div>
        <h1>Credits</h1>
        <Paragraph>NetBird Control is built on these open-source projects. Thank you to their authors.</Paragraph>
      </div>

      <Section title="NetBird Control">
        <span>
          This interface includes code from the NetBird dashboard, so the interface as built is offered under the GNU AGPL v3.0.
          NetBird Control's own code is under the MIT License.
        </span>
        <span className="flex flex-wrap gap-x-4 gap-y-1">
          {source && <ExternalLink href={source.href}>Source Code of v{source.version}</ExternalLink>}
          <ExternalLink href="/licenses/agpl-3.0.txt">GNU AGPL v3.0</ExternalLink>
          <ExternalLink href="/licenses/mit.txt">MIT License</ExternalLink>
        </span>
      </Section>

      {CREDITS.map((credit) => (
        <Section key={credit.name} title={credit.name}>
          <span>{credit.use}</span>
          <span className="text-nb-gray-400">{credit.notice}</span>
          <span className="flex flex-wrap gap-x-4 gap-y-1">
            <ExternalLink href={credit.url}>Project</ExternalLink>
            {credit.licenses.map((license) => (
              <ExternalLink key={license.href} href={license.href}>{license.label}</ExternalLink>
            ))}
          </span>
        </Section>
      ))}
    </div>
  );
}

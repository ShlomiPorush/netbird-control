import { AccessCheckView } from '@/components/access/AccessCheckForm';
import { AccessPageHeader } from '@/components/access/AccessPageHeader';

export default function AccessCheckPage() {
  return (
    <>
      <AccessPageHeader title="Access Check">
        Check whether a user is authorized for a resource, or everyone who is - by the same rules Remote Access uses:
        the user&apos;s groups and their devices&apos; groups against the policies, with blocking rules winning.
        Remote Access doesn&apos;t run posture checks, so it allows what shows here as Authorized If Posture Checks Pass.
        The device details show what each device can reach right now.
      </AccessPageHeader>
      <AccessCheckView />
    </>
  );
}

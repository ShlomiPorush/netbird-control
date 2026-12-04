import { AccessPageHeader } from '@/components/access/AccessPageHeader';
import AccessCheck from '@/pages/AccessCheck';

export default function AccessCheckPage() {
  return (
    <>
      <AccessPageHeader title="Access Check" />
      <div className="p-default pb-8">
        <div className="nb-legacy">
          <AccessCheck />
        </div>
      </div>
    </>
  );
}

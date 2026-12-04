import { AccessPageHeader } from '@/components/access/AccessPageHeader';
import AccessReview from '@/pages/AccessReview';

export default function AccessReviewPage() {
  return (
    <>
      <AccessPageHeader title="Access Review" />
      <div className="p-default pb-8">
        <div className="nb-legacy">
          <AccessReview />
        </div>
      </div>
    </>
  );
}

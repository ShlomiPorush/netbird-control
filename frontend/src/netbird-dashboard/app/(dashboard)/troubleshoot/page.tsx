import Paragraph from '@nb/components/Paragraph';
import { TroubleshootView } from '@/components/troubleshoot/TroubleshootView';

export default function TroubleshootPage() {
  return (
    <>
      <div className="p-default py-6">
        <h1>Troubleshoot</h1>
        <Paragraph>
          Something not working? Pick your device (and optionally what you are trying to reach) - the app checks the connection from every side it can see and tells you what to do next.
        </Paragraph>
      </div>
      <TroubleshootView />
    </>
  );
}

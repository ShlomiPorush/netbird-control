// Modified by netbird-control on 2026-12-04. See NOTICE.md.
import InlineLink from "@nb/components/InlineLink";
import Paragraph from "@nb/components/Paragraph";
import { ExternalLinkIcon } from "lucide-react";
import PageContainer from "@nb/layouts/PageContainer";
import { useSearchParams } from "react-router-dom";
import { defaultLogRange } from "@/components/logs/DateRangePicker";
import { TrafficEventsView } from "@/components/logs/TrafficEventsView";
import { useViewer } from "@/contexts/ViewerContext";
import { last24HoursRange } from "@/lib/home";

const TRAFFIC_EVENTS_DOC_LINK =
  "https://docs.netbird.io/how-to/traffic-events-logging";

export default function NetworkTrafficPage() {
  const { restricted, can, tenantAdmin } = useViewer();
  const seesAll = !restricted || can("activity.all") || tenantAdmin;
  const [searchParams] = useSearchParams();
  const last24Hours = searchParams.get("range") === "24h";

  return (
    <PageContainer>
      <div className="p-default py-6">
        <h1>Traffic Events</h1>
        <Paragraph>
          Browse and search the traffic events captured for your network.{" "}
          <InlineLink href={TRAFFIC_EVENTS_DOC_LINK} target="_blank">
            Learn more <ExternalLinkIcon size={12} />
          </InlineLink>
        </Paragraph>
      </div>

      <TrafficEventsView
        defaultRange={defaultLogRange}
        initialRange={last24Hours ? last24HoursRange : undefined}
        rangeIsFilter={true}
        showTypeAndFilters={true}
        showRouter={true}
        seesAll={seesAll}
      />
    </PageContainer>
  );
}

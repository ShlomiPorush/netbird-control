// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Badge from "@nb/components/Badge";
import LongArrowBidirectionalIcon from "@nb/assets/icons/LongArrowBidirectionalIcon";
import LongArrowLeftIcon from "@nb/assets/icons/LongArrowLeftIcon";

type Props = {
  bidirectional: boolean;
};
export default function AccessControlDirectionCell({
  bidirectional,
}: Readonly<Props>) {
  return (
    <div
      className={"flex h-full"}
      title={bidirectional ? "Bidirectional" : "One-way"}
    >
      {bidirectional ? (
        <Badge variant={"green"} className={"py-2 px-4"}>
          <LongArrowBidirectionalIcon
            size={60}
            autoHeight={true}
            className={"fill-green-600 dark:fill-green-500"}
          />
        </Badge>
      ) : (
        <Badge variant={"blueDark"} className={"py-2 px-4"}>
          <LongArrowLeftIcon
            size={60}
            autoHeight={true}
            className={"fill-sky-600 dark:fill-sky-400 rotate-180"}
          />
        </Badge>
      )}
    </div>
  );
}

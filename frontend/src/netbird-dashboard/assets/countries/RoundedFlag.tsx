// Modified by netbird-control on 2026-12-01. See NOTICE.md.
import { memo } from "react";

type Props = {
  country: string;
  size?: number;
};
const RoundedFlag = ({ country, size = 20 }: Props) => {
  return (
    <div
      className={
        "shrink-0 overflow-hidden rounded-full relative shadow-xl flex items-center justify-center"
      }
      style={{
        width: size == 14 ? 20 : size,
        height: size == 14 ? 20 : size,
      }}
    >
      <img
        src={`/flags/4x3/${country.toLowerCase()}.svg`}
        alt={country}
        className={"absolute inset-0 h-full w-full object-cover object-center"}
      />
    </div>
  );
};

export default memo(RoundedFlag);

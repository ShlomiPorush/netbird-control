// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import {
  SelectDropdown,
  SelectOption,
} from "@nb/components/select/SelectDropdown";
import { MapPin } from "lucide-react";
import { createElement, useMemo } from "react";
import { useCities } from "@/lib/queries";

type Props = {
  value: string;
  onChange: (value: string) => void;
  country: string;
};
export const CitySelector = ({ value, onChange, country }: Props) => {
  const { data: cities, isLoading } = useCities(country);

  const cityList = useMemo(() => {
    const pinIcon = (props: {
      size?: number;
      width?: number;
      country?: string;
    }) =>
      createElement(MapPin, {
        ...props,
      });
    if (!cities) return [];

    const all = cities?.map((city) => {
      return {
        label: city.city_name,
        value: city.city_name,
        icon: pinIcon,
      } as SelectOption;
    }) as SelectOption[];

    all.unshift({ label: "All Locations", value: "", icon: pinIcon });
    return all;
  }, [cities]);

  return (
    <div className={"block w-full min-w-0"}>
      <SelectDropdown
        isLoading={isLoading}
        showSearch={true}
        placeholder={"Select city (optional)..."}
        searchPlaceholder={"Search city..."}
        value={value}
        onChange={onChange}
        options={cityList || []}
      />
    </div>
  );
};

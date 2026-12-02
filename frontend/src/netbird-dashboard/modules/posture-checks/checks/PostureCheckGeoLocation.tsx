// Modified by netbird-control on 2026-12-02. See NOTICE.md.
import Button from "@nb/components/Button";
import HelpText from "@nb/components/HelpText";
import InlineLink from "@nb/components/InlineLink";
import { Label } from "@nb/components/Label";
import { ModalClose, ModalFooter } from "@nb/components/modal/Modal";
import Paragraph from "@nb/components/Paragraph";
import { RadioGroup, RadioGroupItem } from "@nb/components/RadioGroup";
import { CitySelector } from "@nb/components/ui/CitySelector";
import { CountrySelector } from "@nb/components/ui/CountrySelector";
import { uniqueId } from "lodash";
import {
  ExternalLinkIcon,
  FlagIcon,
  MinusCircleIcon,
  PlusCircle,
  ShieldCheck,
  ShieldXIcon,
} from "lucide-react";
import { useState } from "react";
import type { GeoLocationCheck } from "@/lib/types";
import { PostureCheckCard } from "@nb/modules/posture-checks/ui/PostureCheckCard";

type Props = {
  value?: GeoLocationCheck;
  onChange: (value: GeoLocationCheck | undefined) => void;
  disabled?: boolean;
};

export const PostureCheckGeoLocation = ({
  value,
  onChange,
  disabled,
}: Props) => {
  const [open, setOpen] = useState(false);

  return (
    <PostureCheckCard
      open={open}
      setOpen={setOpen}
      icon={<FlagIcon size={16} />}
      title={"Country & Region"}
      description={
        "Restrict access in your network based on country or region."
      }
      iconClass={"bg-gradient-to-tr from-indigo-500 to-indigo-400"}
      modalWidthClass={"max-w-2xl"}
      active={!!value}
      onReset={() => onChange(undefined)}
      license={
        <div className={"text-xs max-w-xs"}>
          This check includes GeoLite2 data created by MaxMind, available from{" "}
          <InlineLink href={"https://www.maxmind.com"} target={"_blank"}>
            https://www.maxmind.com
          </InlineLink>
        </div>
      }
    >
      <CheckContent
        value={value}
        onChange={(v) => {
          onChange(v);
          setOpen(false);
        }}
        disabled={disabled}
      />
    </PostureCheckCard>
  );
};

type LocationRow = { id: string; country_code: string; city_name: string };

const CheckContent = ({ value, onChange, disabled }: Props) => {
  const [allowDenyLocation, setAllowDenyLocation] = useState<string>(
    value?.action ? value.action : "allow",
  );
  const [locations, setLocations] = useState<LocationRow[]>(
    value?.locations?.map((l) => {
      return {
        id: uniqueId("location"),
        country_code: l.country_code,
        city_name: l.city_name || "",
      };
    }) || [],
  );

  const updateLocation = (id: string, location: LocationRow) => {
    setLocations((current) =>
      current.map((l) => (l.id === id ? location : l)),
    );
  };

  const removeLocation = (id: string) => {
    setLocations(locations.filter((l) => l.id !== id));
  };

  const addLocation = () => {
    setLocations([
      ...locations,
      { id: uniqueId("location"), country_code: "", city_name: "" },
    ]);
  };

  const chosen = locations.filter((l) => l.country_code);
  const noCountry = chosen.length === 0;

  return (
    <>
      <div className={"flex flex-col px-8 gap-2 pb-6"}>
        <div className={"flex flex-col sm:flex-row justify-between items-start gap-4 sm:gap-10 mt-2"}>
          <div>
            <Label>Allow or Block Location</Label>
            <HelpText className={""}>
              Choose whether you want to allow or block access from specific
              countries or regions
            </HelpText>
          </div>
          <RadioGroup value={allowDenyLocation} onChange={setAllowDenyLocation}>
            <RadioGroupItem value={"allow"} variant={"green"}>
              <ShieldCheck size={16} />
              Allow
            </RadioGroupItem>
            <RadioGroupItem value={"deny"} variant={"red"}>
              <ShieldXIcon size={16} />
              Block
            </RadioGroupItem>
          </RadioGroup>
        </div>
        {locations.length > 0 && (
          <div className={"mb-2 flex flex-col gap-2 w-full "}>
            {locations.map((location) => {
              return (
                <div
                  key={location.id}
                  className={"flex gap-2 min-w-0"}
                  data-testid={"geo-location-row"}
                >
                  <CountrySelector
                    value={location.country_code}
                    onChange={(value) => {
                      updateLocation(location.id, {
                        ...location,
                        country_code: value,
                        city_name: "",
                      });
                    }}
                  />
                  {location.country_code && (
                    <CitySelector
                      value={location.city_name || ""}
                      onChange={(value) => {
                        updateLocation(location.id, {
                          ...location,
                          city_name: value,
                        });
                      }}
                      country={location.country_code}
                    />
                  )}

                  <Button
                    className={"h-[42px]"}
                    variant={"default-outline"}
                    onClick={() => removeLocation(location.id)}
                  >
                    <MinusCircleIcon size={15} />
                  </Button>
                </div>
              );
            })}
          </div>
        )}
        <Button
          variant={"dotted"}
          size={"sm"}
          disabled={allowDenyLocation == "all" || disabled}
          onClick={addLocation}
        >
          <PlusCircle size={16} />
          Add Location
        </Button>
        {noCountry && value && (
          <div
            className={"text-xs text-red-500"}
            role={"alert"}
            data-testid={"geo-no-country"}
          >
            Add at least one country, or turn this check off.
          </div>
        )}
      </div>

      <ModalFooter className={"items-center"}>
        <div className={"w-full"}>
          <Paragraph className={"text-sm mt-auto"}>
            Learn more about
            <InlineLink
              href={
                "https://docs.netbird.io/how-to/manage-posture-checks#geolocation-check"
              }
              target={"_blank"}
            >
              Country & Region Check
              <ExternalLinkIcon size={12} />
            </InlineLink>
          </Paragraph>
        </div>
        <div className={"flex gap-3 w-full justify-end"}>
          <ModalClose asChild={true}>
            <Button variant={"secondary"}>Cancel</Button>
          </ModalClose>
          <Button
            variant={"primary"}
            onClick={() => {
              if (noCountry) return;
              onChange({
                action: allowDenyLocation as "allow" | "deny",
                locations: chosen.map((l) =>
                  l.city_name
                    ? { country_code: l.country_code, city_name: l.city_name }
                    : { country_code: l.country_code },
                ),
              });
            }}
            disabled={noCountry || disabled}
            data-testid={"geo-save"}
          >
            Save
          </Button>
        </div>
      </ModalFooter>
    </>
  );
};

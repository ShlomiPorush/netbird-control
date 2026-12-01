// Modified by netbird-control on 2026-12-01. See NOTICE.md.
import Button from "@nb/components/Button";
import Card from "@nb/components/Card";
import Paragraph from "@nb/components/Paragraph";
import SquareIcon from "@nb/components/SquareIcon";
import { CircleAlertIcon, Undo2Icon } from "lucide-react";
import Skeleton from "react-loading-skeleton";
import { useLocation, useNavigate } from "react-router-dom";

type Props = {
  title?: string;
  description?: string;
};
export const PageNotFound = ({
  title = "The requested page was not found",
  description = "The page you are attempting to access cannot be found. Please verify the URL or return to the dashboard to continue browsing.",
}: Props) => {
  const navigate = useNavigate();
  const location = useLocation();
  const goBack = () => {
    if (location.key === "default") navigate("/");
    else navigate(-1);
  };

  return (
    <>
      <div className={"p-default"}>
        <div
          className={
            "min-h-[70vh] w-full py-10 flex items-center justify-center mx-auto backdrop-blur-sm"
          }
        >
          <Card className={"relative overflow-hidden max-w-4xl max-md:w-full"}>
            <div
              className={
                "absolute z-20 bg-gradient-to-b dark:to-nb-gray-950 dark:from-nb-gray-950/40 w-full h-full"
              }
            ></div>
            <div
              className={
                "absolute w-full h-full left-0 top-0 z-10 px-5 py-3 overflow-hidden"
              }
            >
              <div className={"flex flex-col gap-2"}>
                <Skeleton className={"w-full"} height={70} duration={4} />
                <Skeleton className={"w-full"} height={70} duration={4} />
                <Skeleton className={"w-full"} height={70} duration={4} />
                <Skeleton className={"w-full"} height={70} duration={4} />
                <Skeleton className={"w-full"} height={70} duration={4} />
              </div>
            </div>
            <div
              className={"w-full h-full z-20 relative left-0 top-0 flex py-8"}
            >
              <div className={"inline-flex justify-center w-full"}>
                <div>
                  <div className={"max-w-2xl relative z-50"}>
                    <div className={"text-center flex flex-col gap-2 p-8"}>
                      <div className={"mx-auto"}>
                        {" "}
                        <SquareIcon
                          icon={<CircleAlertIcon size={20} />}
                          color={"netbird"}
                          size={"large"}
                        />
                      </div>
                      <div className={"text-center"}>
                        <h1
                          className={
                            "text-3xl font-medium mx-auto mt-3 capitalize"
                          }
                        >
                          {title}
                        </h1>
                        <Paragraph className={"justify-center my-3 max-w-xl"}>
                          {description}
                        </Paragraph>
                        <Button
                          variant={"secondary"}
                          className={"mt-3"}
                          onClick={goBack}
                        >
                          <Undo2Icon size={15} className={"shrink-0"} />
                          Go Back
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
};

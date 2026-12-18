import Image from "next/image";
import React, { ReactNode } from "react";

interface CommonStatusProps {
  status: string;
  icon?: string;
  rightIcon?: ReactNode;
  shadow?: boolean;
  size?: "default" | "sm";
}

const CommonStatus: React.FC<CommonStatusProps> = ({
  status = "",
  icon,
  rightIcon,
  shadow = false,
  size = "default",
}) => {
  const getStatusStyles = (status: string) => {
    switch (status.toLowerCase()) {
      case "active":
      case "fulfilled":
      case "verified":
      case "yes":
      case "paid":
      case "completed":
      case "approved":
        return "text-cSuccess700 bg-cSuccess50";
      case "pending":
        return "bg-[#FFF6D2] text-[#C89B13]";
      case "unpaid":
      case "cancelled":
      case "restricted":
        return "text-cRed500 bg-cRed50";
      case "publish":
      case "published":
      case "delivered":
        return "text-cSuccess700 bg-cSuccess50 dark:bg-[#052E1D]";
      case "inactive":
      case "suspended":
        return "text-cRed600 bg-[#FEECEB]";
      case "draft":
        return "text-cPrimary600 bg-cPrimary15 dark:bg-[#152556] dark:text-cSuccess500";
      case "trial":
        return "text-cWarning700 bg-cWarning100";
      case "declined":
      case "failed":
        return "text-cRed500 bg-cRed50";
      case "upcoming":
      case "coming soon":
        return "text-cWarning500 bg-cWarning50";
      case "selected":
        return "text-cPrimary500 bg-cPrimary50";
      case "default":
      case "free":
      case "ecommerce":
        return "bg-cPrimary50 text-cPrimary600";
      case "landing page":
        return "bg-[#F5FBFF] text-[#0086C9]";
      case "primary":
        return "bg-cPrimary100 text-cPrimary600";
      case "unverified":
      case "guest":
      case "guest customer":
        return "text-cWarning600 bg-cWarning50";
      case "premium":
        return "text-cWarning600 bg-cWarning100";
      case "processing":
        return "text-cOrange500 bg-cOrange100";
      case "shipped":
        return "text-[#3F51B5] bg-[#FAF5FF]";
      case "confirmed":
      case "registered":
        return "text-cSuccess500 bg-cSuccess50";
      case "out for delivery":
        return "text-[#0086C9] bg-[#F5FBFF]";
      case "expired":
      case "rejected":
        return "text-[#D92D20] bg-[#FEECEB]";
      case "pos":
        return "text-[#811CD6] bg-[#FAF5FF]";
      case "partially_refunded":
        return "text-[#D08500] bg-[#FEF8C5]";

      default:
        return "text-cGray700 bg-cGray100";
    }
  };

  const getSizeStyles = (size: string) => {
    switch (size) {
      case "sm":
        return "px-2.5 py-0.5 text-xs rounded-2xl font-medium";
      case "default":
      default:
        return "px-3 py-1 text-xs-medium text-sm-medium rounded-br16";
    }
  };

  // For sm size, always use default colors regardless of status
  const getColorStyles = (status: string) => {
    return getStatusStyles(status);
  };

  return (
    <div
      className={`w-fit gap-x-1.5 font-medium  flex justify-center items-center leading-[18px] truncate ${
        shadow && "shadow-custom-base"
      } ${getSizeStyles(size)} ${getColorStyles(status)} ${
        status == "pos" ? "uppercase" : "capitalize"
      }`}
    >
      {icon && <Image src={icon} alt="" className="" />}
      {status.split("_").join(" ")} {rightIcon && rightIcon}
    </div>
  );
};

export default CommonStatus;

import { defineTranslations, useTranslation } from "@getpaseo/plugin/client";
import { en, zhCN } from "../shared/translations";

export const messages = defineTranslations({ resources: { en, "zh-CN": zhCN } });
export const useLocale = () => useTranslation(messages);

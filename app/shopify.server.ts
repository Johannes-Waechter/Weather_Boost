import "@shopify/shopify-app-react-router/adapters/node";
import {
  ApiVersion,
  AppDistribution,
  shopifyApp,
} from "@shopify/shopify-app-react-router/server";
import { PrismaSessionStorage } from "@shopify/shopify-app-session-storage-prisma";
import prisma from "./db.server";

const shopify = shopifyApp({
  apiKey: process.env.SHOPIFY_API_KEY,
  apiSecretKey: process.env.SHOPIFY_API_SECRET || "",
  apiVersion: ApiVersion.October25,
  scopes: process.env.SCOPES?.split(","),
  appUrl: process.env.SHOPIFY_APP_URL || "",
  authPathPrefix: "/auth",
  sessionStorage: new PrismaSessionStorage(prisma),
  distribution: AppDistribution.AppStore,
  future: {
    expiringOfflineAccessTokens: true,
  },
  ...(process.env.SHOP_CUSTOM_DOMAIN
    ? { customShopDomains: [process.env.SHOP_CUSTOM_DOMAIN] }
    : {}),
  hooks: {
    afterAuth: async ({ session, admin }) => {
      // Automatic Metafield Installation on App Install
      shopify.registerWebhooks({ session });

      try {
        // Because of circular dependency issues with authenticate.admin in our service, 
        // we'll run the exact GraphQL query directly here in the hook.
        const CREATE_METAFIELD_DEFINITION = `
          mutation CreateMetafieldDefinition($definition: MetafieldDefinitionInput!) {
            metafieldDefinitionCreate(definition: $definition) {
              createdDefinition { id name }
              userErrors { field message }
            }
          }
        `;

        const metafields = [
          {
            name: "Season",
            namespace: "weather_boost",
            key: "season",
            description: "Empfohlene Jahreszeit",
            type: "single_line_text_field",
            validations: [{ name: "choices", value: "[\"spring\", \"summer\", \"autumn\", \"winter\", \"übergangszeit\"]" }]
          },
          {
            name: "Weather Condition",
            namespace: "weather_boost",
            key: "condition",
            description: "Empfohlenes Wetter",
            type: "single_line_text_field",
            validations: [{ name: "choices", value: "[\"sun\", \"rain\", \"snow\", \"clouds\", \"storm\"]" }]
          }
        ];

        for (const field of metafields) {
          await admin.graphql(CREATE_METAFIELD_DEFINITION, {
            variables: {
              definition: { ...field, ownerType: "PRODUCT", pin: true },
            },
          });
        }
        console.log("Weather-Boost Metafields installed for shop:", session.shop);
      } catch (error) {
        console.error("Failed to install default metafields on install:", error);
      }
    },
  },
});

export default shopify;
export const apiVersion = ApiVersion.October25;
export const addDocumentResponseHeaders = shopify.addDocumentResponseHeaders;
export const authenticate = shopify.authenticate;
export const unauthenticated = shopify.unauthenticated;
export const login = shopify.login;
export const registerWebhooks = shopify.registerWebhooks;
export const sessionStorage = shopify.sessionStorage;

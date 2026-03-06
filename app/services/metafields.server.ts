import { authenticate } from "../shopify.server";

// We define our required metafields here
// These will be registered on the Product resource so merchants can assign season/weather per product.
export const WEATHER_BOOST_METAFIELDS = [
    {
        name: "Season",
        namespace: "weather_boost",
        key: "season",
        description: "Empfohlene Jahreszeit (spring, summer, autumn, winter)",
        type: "single_line_text_field",
        pin: true,
    },
    {
        name: "Weather Condition",
        namespace: "weather_boost",
        key: "condition",
        description: "Empfohlenes Wetter (sun, rain, snow, clouds)",
        type: "single_line_text_field",
        pin: true,
    },
];

/**
 * Registers the required metafield definitions for the app on the store.
 * We can call this during install or from the settings UI.
 */
export async function registerMetafieldDefinitions(request: Request) {
    const { admin } = await authenticate.admin(request);

    // Use the GraphQL API to create Metafield Definitions on the PRODUCT ownerType
    const CREATE_METAFIELD_DEFINITION = `
    mutation CreateMetafieldDefinition($definition: MetafieldDefinitionInput!) {
      metafieldDefinitionCreate(definition: $definition) {
        createdDefinition {
          id
          name
        }
        userErrors {
          field
          message
        }
      }
    }
  `;

    const results = [];

    for (const field of WEATHER_BOOST_METAFIELDS) {
        const response = await admin.graphql(CREATE_METAFIELD_DEFINITION, {
            variables: {
                definition: {
                    name: field.name,
                    namespace: field.namespace,
                    key: field.key,
                    description: field.description,
                    type: field.type,
                    ownerType: "PRODUCT",
                    pin: field.pin,
                },
            },
        });

        const body = await response.json();

        // Check if it already exists or if there's an error
        if (body.data?.metafieldDefinitionCreate?.userErrors?.length > 0) {
            console.error(`Error creating metafield ${field.key}:`, body.data.metafieldDefinitionCreate.userErrors);
            results.push({ field: field.key, status: "error", errors: body.data.metafieldDefinitionCreate.userErrors });
        } else {
            console.log(`Successfully created metafield definition: ${field.key}`);
            results.push({ field: field.key, status: "created" });
        }
    }

    return results;
}

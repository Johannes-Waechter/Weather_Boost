import { useEffect } from "react";
import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useFetcher, useLoaderData } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { authenticate } from "../shopify.server";
import { boundary } from "@shopify/shopify-app-react-router/server";
import prisma from "../db.server";

// 1. Lade die aktuellen Einstellungen aus der Datenbank
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shopDomain = session.shop;

  let config = await prisma.appConfig.findUnique({
    where: { shop: shopDomain }
  });

  // Wenn noch keine Config für diesen Shop existiert, erstellen wir den Standard-Eintrag
  if (!config) {
    config = await prisma.appConfig.create({
      data: { shop: shopDomain, isActive: true, fallbackEnabled: true, openWeatherApiKey: "" }
    });
  }

  return { config, shopDomain };
};

// 2. Speichere neue Einstellungen in der Datenbank
export const action = async ({ request }: ActionFunctionArgs) => {
  const { session, admin } = await authenticate.admin(request);
  const shopDomain = session.shop;

  const formData = await request.formData();
  const actionType = formData.get("actionType");

  // Wenn der Notfall-Button geklickt wird: Registriere Metafelder sofort!
  if (actionType === "install_metafields") {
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
    let errors = [];
    for (const field of metafields) {
      const res = await admin.graphql(CREATE_METAFIELD_DEFINITION, {
        variables: { definition: { ...field, ownerType: "PRODUCT", pin: true } },
      });
      const data = await res.json();
      if (data.data?.metafieldDefinitionCreate?.userErrors?.length > 0) {
        errors.push(data.data.metafieldDefinitionCreate.userErrors);
      }
    }
    return { success: true, message: errors.length > 0 ? "Metafelder mit Warnungen erstellt." : "Metafelder erfolgreich installiert!" };
  }

  // Ansonsten: Speichere Settings
  const apiKey = String(formData.get("openWeatherApiKey") || "");
  const isActive = formData.get("isActive") === "true";
  const fallbackEnabled = formData.get("fallbackEnabled") === "true";

  await prisma.appConfig.update({
    where: { shop: shopDomain },
    data: {
      openWeatherApiKey: apiKey,
      isActive,
      fallbackEnabled
    }
  });

  return { success: true, message: "Einstellungen gespeichert!" };
};

// 3. Das eigentliche Dashboard (Frontend UI)
export default function Index() {
  const { config, shopDomain } = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const shopify = useAppBridge();

  const isSaving = fetcher.state === "submitting" || fetcher.state === "loading";

  // Erfolgs-Toast anzeigen, wenn Speichern erfolgreich war
  useEffect(() => {
    if (fetcher.data?.message) {
      shopify.toast.show(fetcher.data.message as string);
    }
  }, [fetcher.data, shopify]);

  const bulkEditModeUrl = `shopify:admin/bulk?resource_name=Product&edit=metafields.weather_boost.season,metafields.weather_boost.condition`;

  return (
    <s-page heading="Weather-Boost Dashboard">
      <s-box padding="base">
        <s-paragraph>
          Willkommen bei Weather-Boost! Konfiguriere hier deine App, damit sie Produkte basierend auf dem Wetter (oder der Jahreszeit) intelligent priorisieren kann.
        </s-paragraph>
      </s-box>

      <fetcher.Form method="post">
        {/* Haupt-Einstellungen */}
        <s-section heading="Wetter API Einstellungen">
          <s-paragraph>
            Um das aktuelle Wetter deiner Besucher abzurufen, benötigen wir einen kostenlosen API Key von
            <s-link href="https://openweathermap.org/api" target="_blank"> OpenWeatherMap</s-link>.
          </s-paragraph>

          <s-box paddingBlockStart="base">
            <label htmlFor="openWeatherApiKey" style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold' }}>
              OpenWeather API Key
            </label>
            <input
              id="openWeatherApiKey"
              name="openWeatherApiKey"
              type="text"
              defaultValue={config.openWeatherApiKey || ""}
              placeholder="z.B. 1a2b3c4d5e6f7g8h9i0j..."
              style={{ width: '100%', padding: '8px', border: '1px solid #ccc', borderRadius: '4px' }}
            />
          </s-box>

          <s-box paddingBlockStart="base">
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
              <input
                name="isActive"
                type="checkbox"
                value="true"
                defaultChecked={config.isActive}
              />
              <span style={{ fontWeight: 'bold' }}>App & Widget im Shop aktivieren</span>
            </label>
          </s-box>

          <s-box paddingBlockStart="base">
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
              <input
                name="fallbackEnabled"
                type="checkbox"
                value="true"
                defaultChecked={config.fallbackEnabled}
              />
              <span>Jahreszeiten-Fallback nutzen (Wenn Wetter nicht ermittelbar ist, z.B. bei AdBlockern)</span>
            </label>
          </s-box>

          <s-box paddingBlockStart="large">
            <s-button type="submit" {...(isSaving ? { loading: true } : {})}>
              Einstellungen speichern
            </s-button>
          </s-box>
        </s-section>
      </fetcher.Form>

      {/* Produkt-Zuordnung (Die Antwort auf die User-Frage!) */}
      <s-section heading="Produkte nach Wetter & Jahreszeit markieren">
        <s-paragraph>
          Die nötigen Metafelder ("Saison" und "Wetter") wurden bei der Installation automatisch in deinem Shopify Store angelegt.
          Damit die App weiß, welche Produkte sie bei Regen oder im Sommer anzeigen soll, musst du diese Felder bei deinen Produkten ausfüllen.
        </s-paragraph>

        <s-box paddingBlockStart="base">
          <s-box padding="base" borderWidth="base" borderRadius="base" background="subdued" borderColor="border-subdued">
            <strong>Tipp für viele Produkte: </strong>
            Nutze den Shopify Massen-Editor, um blitzschnell hunderte Produkte gleichzeitig wie in einer Excel-Tabelle zu taggen.
          </s-box>
        </s-box>

        <s-box paddingBlockStart="base">
          <s-button
            variant="primary"
            onClick={() => shopify.toast.show("Öffne Bulk Editor...")}
            href={bulkEditModeUrl}
            target="_top"
          >
            Alle Produkte im Bulk-Editor bearbeiten (Massenbearbeitung)
          </s-button>
        </s-box>
      </s-section>

      <s-section heading="Troubleshooting (Fehlerbehebung)">
        <fetcher.Form method="post">
          <s-paragraph>
            Falls die Metafelder (Saison & Wetter) nicht in deinen Produkten auftauchen, klicke hier, um die Installation in deinem Store jetzt manuell zu erzwingen.
          </s-paragraph>
          <s-box paddingBlockStart="base">
            <input type="hidden" name="actionType" value="install_metafields" />
            <s-button type="submit" {...(isSaving ? { loading: true } : {})}>
              Metafelder jetzt erzwingen (Installieren)
            </s-button>
          </s-box>
        </fetcher.Form>
      </s-section>

    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};

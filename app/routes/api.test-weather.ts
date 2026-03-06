import { data } from "react-router";
import type { LoaderFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { getRecommendationsForIp } from "../services/recommendations.server";

/**
 * A secret internal route to test our new services without needing a real storefront.
 * This route reads the IP, queries the services, and returns the result as JSON.
 * It is protected by Shopify authentication, so only the merchant can access it in the admin.
 */
export async function loader({ request }: LoaderFunctionArgs) {
    // Ensure the caller is an authenticated Shopify merchant
    const { session } = await authenticate.admin(request);
    const shopDomain = session.shop;

    // Extract IP (In production behind load balancers, we might need X-Forwarded-For)
    // For local Remix dev, we can get it from the request headers
    const clientIp =
        request.headers.get("x-forwarded-for") ||
        request.headers.get("x-real-ip") ||
        "127.0.0.1";

    // Extract the first IP if it's a comma-separated list
    const cleanIp = clientIp.split(',')[0].trim();

    // Call our master service
    const recommendations = await getRecommendationsForIp(cleanIp, shopDomain);

    return data({
        detectedIp: cleanIp,
        shop: shopDomain,
        result: recommendations
    });
}

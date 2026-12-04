"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, AlertCircle, CheckCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";

export default function PasskeyRegisterPage() {
    const router = useRouter();
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [success, setSuccess] = useState(false);
    const [email, setEmail] = useState("");

    async function handleRegisterPasskey() {
        if (!email) {
            setError("Please enter your email address");
            return;
        }

        setIsLoading(true);
        setError(null);
        setSuccess(false);

        try {

            // Step 1: Get registration options
            const optsRes = await fetch("/api/auth/passkey/register", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email, step: "options" }),
            });
            const opts = await optsRes.json();

            if (!optsRes.ok) {
                throw new Error(opts.error || "Failed to get passkey options");
            }

            // Step 2: Start registration with browser
            const { startRegistration } = await import("@simplewebauthn/browser");
            const attResp = await startRegistration({ optionsJSON: opts });

            // Step 3: Verify registration
            const verifyRes = await fetch("/api/auth/passkey/register", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email, step: "verify", attestationResponse: attResp }),
            });
            const verifyData = await verifyRes.json();

            if (!verifyRes.ok) {
                throw new Error(verifyData.error || "Failed to register passkey");
            }

            setSuccess(true);
            setTimeout(() => router.push("/member/login"), 2000);
        } catch (e) {
            console.error("Passkey registration error:", e);
            setError(e instanceof Error ? e.message : "Passkey registration failed");
        } finally {
            setIsLoading(false);
        }
    }

    return (
        <div className="site-container site-page-band flex items-center justify-center">
            <Card className="w-full max-w-md">
                <CardHeader>
                    <CardTitle>Register Passkey</CardTitle>
                    <CardDescription>
                        Register a passkey to enable biometric login for your account.
                    </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                    {error && (
                        <Alert variant="destructive">
                            <AlertCircle className="h-4 w-4" />
                            <AlertTitle>Error</AlertTitle>
                            <AlertDescription>{error}</AlertDescription>
                        </Alert>
                    )}
                    {success && (
                        <Alert className="border-green-500 text-green-700">
                            <CheckCircle className="h-4 w-4" />
                            <AlertTitle>Success!</AlertTitle>
                            <AlertDescription>
                                Passkey registered successfully. Redirecting to login...
                            </AlertDescription>
                        </Alert>
                    )}
                    <div className="space-y-2">
                        <label htmlFor="email" className="text-sm font-medium">
                            Email Address
                        </label>
                        <Input
                            id="email"
                            type="email"
                            placeholder="john@example.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            disabled={isLoading || success}
                        />
                    </div>
                    <Button
                        onClick={handleRegisterPasskey}
                        className="w-full"
                        disabled={isLoading || success}
                    >
                        {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Register Passkey
                    </Button>
                    <Button
                        variant="outline"
                        onClick={() => router.push("/member/login")}
                        className="w-full"
                        disabled={isLoading}
                    >
                        Back to Login
                    </Button>
                </CardContent>
            </Card>
        </div>
    );
}

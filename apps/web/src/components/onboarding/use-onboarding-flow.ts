"use client";

import { useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import QRCode from "qrcode";
import { verifyTotpClient } from "@/lib/totp-verify";
import { generateTotpSecret } from "@/lib/totp-secret";
import { generateOpenPgpV6Keypair, runRecoveryKeyDecryptionChallenge } from "@/lib/openpgp-v6";
import type { UserProfile, Membership } from "./onboarding-shared";

/**
 * State, effects and handlers of the onboarding flow, moved verbatim out of app/onboarding/page.tsx
 * (1 kLoC ceiling). The page and each step read what they need from the returned object.
 */
export function useOnboardingFlow() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const slugParam = searchParams.get("slug");

  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [, setMemberships] = useState<Membership[]>([]);
  const [activeOrg, setActiveOrg] = useState<Membership | null>(null);

  // Active step (1 to 7) & max unlocked step
  const [activeStep, setActiveStep] = useState<number>(1);
  const [maxUnlockedStep, setMaxUnlockedStep] = useState<number>(1);

  // Step 1: Workspace Identity
  const [orgName, setOrgName] = useState("");
  const [orgSlug, setOrgSlug] = useState("");
  const [programName, setProgramName] = useState("Portal disclosure");
  const [securityContactUrl, setSecurityContactUrl] = useState("");
  const [step1Completed, setStep1Completed] = useState(false);
  const [step1Error, setStep1Error] = useState<string | null>(null);

  // Step 2: Authenticator MFA
  const [mfaSecret, setMfaSecret] = useState("");
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>("");
  const [mfaCode, setMfaCode] = useState("");
  const [showManualSecret, setShowManualSecret] = useState(false);
  const [mfaVerified, setMfaVerified] = useState(false);
  const [mfaError, setMfaError] = useState<string | null>(null);
  const [secretCopied, setSecretCopied] = useState(false);

  // Step 3: Domain Proof
  const [domainInput, setDomainInput] = useState("");
  const [domainVerified, setDomainVerified] = useState(false);
  const [domainVerifying, setDomainVerifying] = useState(false);
  const [domainCheckedTime, setDomainCheckedTime] = useState<string | null>(null);
  const [domainError, setDomainError] = useState<string | null>(null);
  const [copiedTxtHost, setCopiedTxtHost] = useState(false);
  const [copiedTxtValue, setCopiedTxtValue] = useState(false);

  // Step 4: Personal Local Key
  const [personalPassphrase, setPersonalPassphrase] = useState("");
  const [confirmPersonalPassphrase, setConfirmPersonalPassphrase] = useState("");
  const [personalKeyGenerated, setPersonalKeyGenerated] = useState(false);
  const [personalKeyFingerprint, setPersonalKeyFingerprint] = useState("");
  const [personalKeyError, setPersonalKeyError] = useState<string | null>(null);

  // Step 5: Master Recovery Key & Challenge
  const [recoveryPassphrase, setRecoveryPassphrase] = useState("");
  const [confirmRecoveryPassphrase, setConfirmRecoveryPassphrase] = useState("");
  const [recoveryDownloaded, setRecoveryDownloaded] = useState(false);
  const [recoveryFingerprint, setRecoveryFingerprint] = useState("");
  const [recoveryPublicKeyArmored, setRecoveryPublicKeyArmored] = useState("");
  const [recoveryPrivateKeyArmored, setRecoveryPrivateKeyArmored] = useState("");
  const [testPassphrase, setTestPassphrase] = useState("");
  const [recoveryChallengePassed, setRecoveryChallengePassed] = useState(false);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);

  // Step 6: Program Defenders
  const [defenders, setDefenders] = useState([
    { id: "owner", name: "Sarah Chen", role: "Owner / defender", active: true, keyStatus: "active personal key" },
    { id: "def1", name: "Mina Patel", role: "Program defender", active: true, keyStatus: "active personal key" },
    { id: "def2", name: "Jonah Brooks", role: "Program defender", active: true, keyStatus: "active personal key" },
  ]);
  const [defendersConfirmed, setDefendersConfirmed] = useState(false);

  // Step 7: Sign & Activate
  const [activating, setActivating] = useState(false);
  const [activationError, setActivationError] = useState<string | null>(null);
  const [activatedSuccess, setActivatedSuccess] = useState(false);

  // Load user profile & memberships
  useEffect(() => {
    async function loadData() {
      try {
        const res = await fetch("/api/auth/me", { credentials: "include" });
        if (!res.ok) {
          window.location.href = "/auth/login";
          return;
        }
        const data = await res.json();
        setUser(data.user);
        const orgs: Membership[] = data.memberships || [];
        setMemberships(orgs);

        let current: Membership | undefined;
        if (slugParam) {
          current = orgs.find((o) => o.organizationSlug === slugParam);
        }
        if (!current && orgs.length > 0) {
          current = orgs[0];
        }

        if (current) {
          setActiveOrg(current);
          setOrgName(current.organizationName);
          setOrgSlug(current.organizationSlug);
          if (current.domain) {
            const cleanDomain = current.domain.replace(/^https?:\/\//, "").replace(/\/+$/, "");
            setDomainInput(cleanDomain);
            setSecurityContactUrl(`https://${cleanDomain}/security`);
          } else {
            setDomainInput(`${current.organizationSlug}.example`);
            setSecurityContactUrl(`https://${current.organizationSlug}.example/security`);
          }
          if (current.domainVerified) {
            setDomainVerified(true);
            setDomainCheckedTime("Pre-verified in DNS registry");
          }
          if (current.organizationName && current.organizationSlug) {
            setStep1Completed(true);
          }
          if (data.user?.mfaEnabled) {
            setMfaVerified(true);
          }
          const highestUnlocked = !current.organizationName
            ? 1
            : !data.user?.mfaEnabled
            ? 2
            : !current.domainVerified
            ? 3
            : 7;
          setMaxUnlockedStep((prev) => Math.max(prev, highestUnlocked));

          const stepParam = searchParams.get("step");
          if (stepParam) {
            const parsed = parseInt(stepParam, 10);
            if (!isNaN(parsed) && parsed >= 1 && parsed <= 7) {
              setActiveStep(Math.min(parsed, highestUnlocked));
            }
          } else {
            // Default to Step 1 so the entire onboarding wizard is presented from the beginning
            setActiveStep(1);
          }
          if (data.user?.fullName) {
            setDefenders((prev) =>
              prev.map((d) => (d.id === "owner" ? { ...d, name: data.user.fullName || "Owner" } : d))
            );
          }
        }
        setLoading(false);
      } catch {
        window.location.replace("/auth/login");
      }
    }

    loadData();
  }, [slugParam]);

  // Ensure a unique TOTP secret exists whenever entering Step 2 without overwriting an active setup
  useEffect(() => {
    if (activeStep === 2 && !mfaSecret && !mfaVerified) {
      let cancelled = false;
      queueMicrotask(() => {
        if (!cancelled) {
          setMfaSecret(generateTotpSecret());
        }
      });
      return () => {
        cancelled = true;
      };
    }
  }, [activeStep, mfaSecret, mfaVerified]);

  // Generate scannable RFC 6238 TOTP QR code data URL
  useEffect(() => {
    if (mfaSecret) {
      const issuer = "caulvyn";
      const account = user?.email || "owner@example.com";
      const otpauthUri = `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(
        account
      )}?secret=${mfaSecret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;

      QRCode.toDataURL(otpauthUri, {
        width: 220,
        margin: 2,
        color: {
          dark: "#0B2E22",
          light: "#FFFFFF",
        },
        errorCorrectionLevel: "M",
      })
        .then((url) => setQrCodeDataUrl(url))
        .catch((err) => console.error("QR Code generation error:", err));
    }
  }, [mfaSecret, user?.email]);

  // Step completion checker
  const isStepCompleted = (stepId: number): boolean => {
    switch (stepId) {
      case 1:
        return step1Completed;
      case 2:
        return mfaVerified;
      case 3:
        return domainVerified;
      case 4:
        return personalKeyGenerated;
      case 5:
        return recoveryChallengePassed;
      case 6:
        return defendersConfirmed;
      case 7:
        return activatedSuccess;
      default:
        return false;
    }
  };

  // Step 1: Save Workspace
  const handleSaveStep1 = () => {
    setStep1Error(null);
    if (!orgName.trim() || !orgSlug.trim()) {
      setStep1Error("Organization name and slug are required.");
      return;
    }
    if (!mfaSecret && !mfaVerified) {
      setMfaSecret(generateTotpSecret());
    }
    setStep1Completed(true);
    setMaxUnlockedStep((prev) => Math.max(prev, 2));
    setActiveStep(2);
  };

  // Step 2: Verify MFA (real RFC 6238 TOTP check against generated secret)
  const handleVerifyMfa = async () => {
    setMfaError(null);
    const cleanCode = mfaCode.replace(/\s+/g, "");
    if (mfaVerified && !cleanCode) {
      const nextStep = domainVerified ? 4 : 3;
      setMaxUnlockedStep((prev) => Math.max(prev, nextStep));
      setActiveStep(nextStep);
      return;
    }
    if (!/^\d{6}$/.test(cleanCode)) {
      setMfaError("Please enter a valid 6-digit numerical authenticator code.");
      return;
    }
    const isValid = await verifyTotpClient(mfaSecret, cleanCode);
    if (!isValid) {
      setMfaError("Invalid authenticator code. Please enter the current 6-digit code from your authenticator app.");
      return;
    }
    try {
      const enrollRes = await fetch("/api/auth/enroll-totp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          totpSecret: mfaSecret,
          totpCode: cleanCode,
        }),
      });
      if (!enrollRes.ok) {
        const errData = await enrollRes.json().catch(() => ({}));
        setMfaError(errData.message || "Unable to persist authenticator enrollment. Please try a fresh 6-digit code.");
        return;
      }
    } catch {
      setMfaError("Network error while saving authenticator enrollment. Please retry.");
      return;
    }
    setMfaVerified(true);
    setMfaCode("");
    const nextStep = domainVerified ? 4 : 3;
    setMaxUnlockedStep((prev) => Math.max(prev, nextStep));
    setActiveStep(nextStep);
  };

  // Step 3: Domain Verification
  const handleVerifyDomain = async () => {
    if (!activeOrg) return;
    setDomainError(null);
    setDomainVerifying(true);

    try {
      const res = await fetch("/api/auth/verify-domain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          organizationId: activeOrg.organizationId,
          domain: domainInput.trim(),
        }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.message || "Failed to verify DNS TXT record.");
      }

      setDomainVerified(true);
      setDomainCheckedTime("Just now");
      setMaxUnlockedStep((prev) => Math.max(prev, 4));
      setActiveStep(4);
    } catch (err: unknown) {
      setDomainError(err instanceof Error ? err.message : "Domain verification failed.");
    } finally {
      setDomainVerifying(false);
    }
  };

  // Step 4: Personal Local Key (RFC 9580 v6 Curve25519 + Argon2id S2K + UserKey Registration)
  const handleGeneratePersonalKey = async () => {
    setPersonalKeyError(null);
    if (!personalPassphrase || personalPassphrase.length < 8) {
      setPersonalKeyError("Local encryption passphrase must be at least 8 characters long.");
      return;
    }
    if (personalPassphrase !== confirmPersonalPassphrase) {
      setPersonalKeyError("Passphrases do not match.");
      return;
    }

    try {
      const kp = await generateOpenPgpV6Keypair({
        name: user?.fullName || "Workspace Owner",
        email: user?.email || "owner@example.com",
        passphrase: personalPassphrase,
      });

      // Register public key in USER_KEY table via POST /api/v1/keys (FR-3.1)
      const regRes = await fetch("/api/v1/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          publicKeyArmor: kp.publicKeyArmored,
          fingerprint: kp.fingerprint,
        }),
      });
      if (!regRes.ok && regRes.status !== 409) {
        const errData = await regRes.json().catch(() => ({}));
        throw new Error(errData.message || "Failed to register OpenPGP v6 public key.");
      }

      setPersonalKeyFingerprint(kp.fingerprint);

      const keyPayload = {
        version: 1,
        format: "openpgp-v6-secret-key",
        user_id: user?.id || null,
        key_fingerprint: kp.fingerprint,
        created_at: kp.createdAt,
        armored_private_key: kp.privateKeyArmored,
        armored_public_key: kp.publicKeyArmored,
      };

      const blob = new Blob([JSON.stringify(keyPayload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = ".bbt-user-keys.json";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setPersonalKeyGenerated(true);
      setMaxUnlockedStep((prev) => Math.max(prev, 5));
      setActiveStep(5);
    } catch (err: unknown) {
      setPersonalKeyError(err instanceof Error ? err.message : "Failed to generate personal OpenPGP v6 key.");
    }
  };

  // Step 5: Master Recovery Key (RFC 9580 v6 Curve25519 + Real Cryptographic Decryption Challenge)
  const handleDownloadRecoveryKey = async () => {
    setRecoveryError(null);
    if (!recoveryPassphrase || recoveryPassphrase.length < 8) {
      setRecoveryError("Offline recovery passphrase must be at least 8 characters long.");
      return;
    }
    if (recoveryPassphrase !== confirmRecoveryPassphrase) {
      setRecoveryError("Passphrases do not match.");
      return;
    }
    if (personalPassphrase && recoveryPassphrase === personalPassphrase) {
      setRecoveryError(
        "Security risk: Master recovery passphrase must be different from your personal encryption passphrase.",
      );
      return;
    }

    try {
      const kp = await generateOpenPgpV6Keypair({
        name: `${activeOrg?.organizationName || "Organization"} Master Recovery Key`,
        email: `recovery@${domainInput.trim() || "example.com"}`,
        passphrase: recoveryPassphrase,
      });

      setRecoveryFingerprint(kp.fingerprint);
      setRecoveryPublicKeyArmored(kp.publicKeyArmored);
      setRecoveryPrivateKeyArmored(kp.privateKeyArmored);

      const blob = new Blob([kp.privateKeyArmored], { type: "application/pgp-keys" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "org-recovery-key.asc";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setRecoveryDownloaded(true);
    } catch (err: unknown) {
      setRecoveryError(err instanceof Error ? err.message : "Failed to generate offline Master Recovery Key.");
    }
  };

  const handleRunRecoveryTest = async () => {
    setRecoveryError(null);
    if (!recoveryDownloaded || !recoveryPublicKeyArmored || !recoveryPrivateKeyArmored) {
      setRecoveryError("Please download org-recovery-key.asc before running the decryption challenge.");
      return;
    }
    if (!testPassphrase) {
      setRecoveryError("Enter the offline key passphrase to decrypt the test challenge.");
      return;
    }

    const ok = await runRecoveryKeyDecryptionChallenge({
      publicKeyArmored: recoveryPublicKeyArmored,
      privateKeyArmored: recoveryPrivateKeyArmored,
      passphrase: testPassphrase,
    });
    if (!ok) {
      setRecoveryError("Decryption challenge failed: The provided passphrase could not decrypt the recovery key challenge.");
      return;
    }

    // Best-effort memory hygiene: clear offline private key from React state after challenge passes (FR-3.6)
    setRecoveryPrivateKeyArmored("");
    setRecoveryChallengePassed(true);
    setMaxUnlockedStep((prev) => Math.max(prev, 6));
    setActiveStep(6);
  };

  // Step 6: Defenders
  const handleConfirmDefenders = () => {
    setDefendersConfirmed(true);
    setMaxUnlockedStep((prev) => Math.max(prev, 7));
    setActiveStep(7);
  };

  // Step 7: Sign & Activate
  const handleSignAndActivate = async () => {
    if (!activeOrg) return;
    setActivationError(null);
    setActivating(true);

    try {
      const res = await fetch("/api/auth/complete-onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          organizationId: activeOrg.organizationId,
          domain: domainInput.trim() || undefined,
          ...(recoveryPublicKeyArmored ? { recoveryPublicKey: recoveryPublicKeyArmored } : {}),
          ...(!mfaVerified && mfaSecret && mfaCode.replace(/\s+/g, "").length === 6
            ? {
                totpSecret: mfaSecret,
                totpCode: mfaCode.replace(/\s+/g, ""),
              }
            : {}),
        }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.message || "Failed to complete security onboarding.");
      }

      setActivatedSuccess(true);
      setTimeout(() => {
        router.push("/workspace");
      }, 1500);
    } catch (err: unknown) {
      setActivationError(err instanceof Error ? err.message : "Activation failed. Please retry.");
    } finally {
      setActivating(false);
    }
  };

  const dnsTxtRecordName = `_bbt-challenge.${domainInput || "example.com"}`;
  const dnsTxtRecordValue = `bbt-verification=${activeOrg?.organizationId?.slice(0, 16) || "9b1deb4d3b7d4bad"}`;

  return {
    router,
    searchParams,
    slugParam,
    loading,
    setLoading,
    user,
    setUser,
    setMemberships,
    activeOrg,
    setActiveOrg,
    activeStep,
    setActiveStep,
    maxUnlockedStep,
    setMaxUnlockedStep,
    orgName,
    setOrgName,
    orgSlug,
    setOrgSlug,
    programName,
    setProgramName,
    securityContactUrl,
    setSecurityContactUrl,
    step1Completed,
    setStep1Completed,
    step1Error,
    setStep1Error,
    mfaSecret,
    setMfaSecret,
    qrCodeDataUrl,
    setQrCodeDataUrl,
    mfaCode,
    setMfaCode,
    showManualSecret,
    setShowManualSecret,
    mfaVerified,
    setMfaVerified,
    mfaError,
    setMfaError,
    secretCopied,
    setSecretCopied,
    domainInput,
    setDomainInput,
    domainVerified,
    setDomainVerified,
    domainVerifying,
    setDomainVerifying,
    domainCheckedTime,
    setDomainCheckedTime,
    domainError,
    setDomainError,
    copiedTxtHost,
    setCopiedTxtHost,
    copiedTxtValue,
    setCopiedTxtValue,
    personalPassphrase,
    setPersonalPassphrase,
    confirmPersonalPassphrase,
    setConfirmPersonalPassphrase,
    personalKeyGenerated,
    setPersonalKeyGenerated,
    personalKeyFingerprint,
    setPersonalKeyFingerprint,
    personalKeyError,
    setPersonalKeyError,
    recoveryPassphrase,
    setRecoveryPassphrase,
    confirmRecoveryPassphrase,
    setConfirmRecoveryPassphrase,
    recoveryDownloaded,
    setRecoveryDownloaded,
    recoveryFingerprint,
    setRecoveryFingerprint,
    recoveryPublicKeyArmored,
    setRecoveryPublicKeyArmored,
    recoveryPrivateKeyArmored,
    setRecoveryPrivateKeyArmored,
    testPassphrase,
    setTestPassphrase,
    recoveryChallengePassed,
    setRecoveryChallengePassed,
    recoveryError,
    setRecoveryError,
    defenders,
    setDefenders,
    defendersConfirmed,
    setDefendersConfirmed,
    activating,
    setActivating,
    activationError,
    setActivationError,
    activatedSuccess,
    setActivatedSuccess,
    isStepCompleted,
    handleSaveStep1,
    handleVerifyMfa,
    handleVerifyDomain,
    handleGeneratePersonalKey,
    handleDownloadRecoveryKey,
    handleRunRecoveryTest,
    handleConfirmDefenders,
    handleSignAndActivate,
    dnsTxtRecordName,
    dnsTxtRecordValue,
  };
}

export type OnboardingFlow = ReturnType<typeof useOnboardingFlow>;

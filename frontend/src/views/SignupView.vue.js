/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/template-helpers.d.ts" />
/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/props-fallback.d.ts" />
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter, RouterLink } from 'vue-router';
import signupHeroImage from '../assets/signup-hero.jpg';
import { supabase } from '../lib/supabase';
import { usesPasswordSignIn } from '../lib/passwordSignIn';
import { captureEvent } from '../lib/posthog';
import { useSessionStore } from '../stores/session';
import PayGlueLogo from '../components/PayGlueLogo.vue';
import TurnstileCheck from '../components/TurnstileCheck.vue';
const apiBase = import.meta.env.VITE_API_BASE_URL;
const route = useRoute();
const router = useRouter();
const session = useSessionStore();
// Prefills the email and jumps straight to the code-entry step when arriving
// via the "open PayGlue" link in the confirm-signup email -- a plain deep
// link to this step, not a magic auto-login link, so it carries no token
// and can't hit the PKCE issues that got magic links removed here in the
// first place (PG-142). The access key was already validated server-side
// in step 1 before this email was ever sent, so there's nothing lost by
// skipping straight to code entry.
const email = ref(route.query.email || '');
const accessKey = ref('');
const password = ref('');
const passwordConfirm = ref('');
const captchaToken = ref(null);
// A Turnstile token is single use, so every attempt that spent one asks for
// a fresh one afterwards, whether it worked or not.
const turnstile = ref(null);
const isSending = ref(false);
const sent = ref(Boolean(route.query.email));
const error = ref(null);
// PG-142: 6-digit code entered here instead of a clickable magic link --
// see LoginView.vue for why (link-click PKCE exchange was hitting an
// intermittent, sometimes 20s+ Supabase-side delay on this project).
const otpDigits = ref(['', '', '', '', '', '']);
const otpInputs = ref([]);
const verifying = ref(false);
const otpError = ref(null);
// Same list LoginView uses, configured through VITE_PASSWORD_SIGNIN_EMAILS.
// These accounts set a password here instead of waiting for a magic link.
const isDevEmail = computed(() => usesPasswordSignIn(email.value));
const hasUppercase = computed(() => /[A-Z]/.test(password.value));
const hasLowercase = computed(() => /[a-z]/.test(password.value));
const hasNumber = computed(() => /[0-9]/.test(password.value));
const hasSpecial = computed(() => /[^A-Za-z0-9]/.test(password.value));
const hasLength = computed(() => password.value.length >= 12);
const passwordsMatch = computed(() => password.value === passwordConfirm.value && passwordConfirm.value.length > 0);
const allRequirementsMet = computed(() => hasUppercase.value && hasLowercase.value && hasNumber.value && hasSpecial.value && hasLength.value);
const canSubmit = () => email.value.trim().includes('@') &&
    accessKey.value.trim().length >= 4 &&
    Boolean(captchaToken.value) &&
    (!isDevEmail.value || (allRequirementsMet.value && passwordsMatch.value));
const isSandbox = route.query.sandbox === '1';
onMounted(async () => {
    // Creem appends its own checkout_id (plus order_id/customer_id/product_id/
    // signature) to the return URL regardless of what's in it -- it does not
    // substitute a {CHECKOUT_ID}-style placeholder. `checkout` is kept for any
    // legacy Polar links still floating around.
    const checkout = (route.query.checkout_id || route.query.checkout);
    if (!checkout)
        return;
    accessKey.value = checkout;
    const sandbox = route.query.sandbox === '1';
    try {
        const params = new URLSearchParams({ checkout_id: checkout, ...(sandbox ? { sandbox: '1' } : {}) });
        const resp = await fetch(`${apiBase}/api/v1/auth/access/checkout-info?${params}`);
        if (resp.ok) {
            const data = await resp.json();
            if (data.email)
                email.value = data.email;
        }
    }
    catch {
        // preflight failed -- user types email manually
    }
});
const submit = async () => {
    if (!canSubmit())
        return;
    error.value = null;
    isSending.value = true;
    try {
        await createAccount();
    }
    finally {
        turnstile.value?.reset();
    }
};
const createAccount = async () => {
    // Step 1: validate access key against backend. Always -- there is no
    // frontend-only bypass (PG-142): a dev/test signup without a real
    // Creem/Polar purchase now goes through this exact same call with a
    // secret value the backend recognizes (DEV_BYPASS_LICENSE_KEY, never
    // shipped to the frontend), not a client-visible shortcut.
    {
        const key = accessKey.value.trim();
        const isCheckoutId = key.startsWith('ch_') || /^[a-f0-9-]{32,}$/i.test(key);
        const body = {
            email: email.value.trim(),
            [isCheckoutId ? 'checkout_id' : 'license_key']: key,
            ...(isSandbox ? { sandbox: true } : {}),
        };
        try {
            const resp = await fetch(`${apiBase}/api/v1/auth/access/validate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            if (!resp.ok) {
                const data = await resp.json().catch(() => ({}));
                error.value = data.detail || 'Access key is invalid. Please check your key and try again.';
                isSending.value = false;
                captchaToken.value = null;
                return;
            }
        }
        catch {
            error.value = 'Could not reach the server. Please try again.';
            isSending.value = false;
            return;
        }
        // The moment the funnel was missing: somebody came back with a code the
        // backend accepts. Everything before this is intent.
        //
        // `code_kind` is not cosmetic. Our own PAYGLUE- invite codes redeem through
        // this exact endpoint, so without it a free Reddit tester would be
        // indistinguishable from a paying customer and would quietly inflate the
        // purchase funnel. Prefix check mirrors the backend's own
        // (`license_key.strip().upper().startswith("PAYGLUE-")`); it only labels
        // the event, it decides nothing.
        //
        // Fired here rather than after account creation on purpose -- those are
        // different questions, and the gap between them (people who pay but never
        // finish the magic-link step) is worth seeing, so `signup_completed` below
        // stays a separate event.
        const isPayglueInvite = key.toUpperCase().startsWith('PAYGLUE-');
        captureEvent('signup_code_accepted', {
            code_kind: isPayglueInvite
                ? 'payglue_invite'
                : isCheckoutId
                    ? 'creem_checkout'
                    : 'license_key',
            paid: !isPayglueInvite,
            sandbox: isSandbox,
        });
    }
    // Step 2: create the account
    if (isDevEmail.value) {
        // Password signup, bypasses the magic-link/PKCE flow entirely -- for
        // testing distinct accounts independent of PG-142.
        const { data, error: authError } = await supabase.auth.signUp({
            email: email.value.trim(),
            password: password.value,
            options: captchaToken.value ? { captchaToken: captchaToken.value } : undefined,
        });
        isSending.value = false;
        if (authError) {
            error.value = authError.message || authError.code || 'Something went wrong. Please try again.';
            captchaToken.value = null;
            return;
        }
        if (!data.session) {
            // Supabase deliberately returns no error and no session when
            // signUp() targets an email that already has an account -- an
            // anti-enumeration measure, not a failure. Without this check we'd
            // silently call session.bootstrap() with nothing to bootstrap and
            // the tenant-select route's auth guard would bounce back to /login
            // with no explanation.
            error.value = 'This email already has an account. Please sign in instead, or use its existing password.';
            return;
        }
        captureEvent('signup_completed', { method: 'password' });
        await session.bootstrap();
        router.replace({ name: 'tenant-select' });
        return;
    }
    const { error: authError } = await supabase.auth.signInWithOtp({
        email: email.value.trim(),
        options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
            captchaToken: captchaToken.value,
        },
    });
    isSending.value = false;
    if (authError) {
        error.value = authError.message || authError.code || 'Something went wrong. Please try again.';
        captchaToken.value = null;
        return;
    }
    sent.value = true;
};
const onDigitInput = (i, e) => {
    const raw = e.target.value;
    const val = raw.replace(/[^0-9]/g, '').slice(-1);
    otpDigits.value[i] = val;
    if (val && i < 5)
        otpInputs.value[i + 1]?.focus();
};
const onDigitKeydown = (i, e) => {
    if (e.key === 'Backspace' && !otpDigits.value[i] && i > 0) {
        otpInputs.value[i - 1]?.focus();
    }
};
const onDigitPaste = (e) => {
    const text = e.clipboardData?.getData('text').replace(/[^0-9]/g, '') ?? '';
    if (text.length !== 6)
        return;
    e.preventDefault();
    otpDigits.value = text.split('');
    otpInputs.value[5]?.focus();
};
const verifyCode = async () => {
    const token = otpDigits.value.join('');
    if (token.length !== 6)
        return;
    otpError.value = null;
    verifying.value = true;
    const { data, error: authError } = await supabase.auth.verifyOtp({
        email: email.value.trim(),
        token,
        type: 'email',
    });
    if (authError || !data.session) {
        verifying.value = false;
        otpError.value = authError?.message || 'That code is invalid or expired. Please try again.';
        otpDigits.value = ['', '', '', '', '', ''];
        otpInputs.value[0]?.focus();
        return;
    }
    // Stay disabled (verifying=true) through bootstrap/navigation below -- codes
    // are single-use, so a stray second click here would resubmit an already-
    // consumed token and show a scary "expired" error over a real success.
    captureEvent('signup_completed', { method: 'email_otp' });
    await session.bootstrap();
    router.replace({ name: 'tenant-select' });
};
const backToEmail = () => {
    sent.value = false;
    otpDigits.value = ['', '', '', '', '', ''];
    otpError.value = null;
};
const __VLS_ctx = {};
let __VLS_components;
let __VLS_intrinsics;
let __VLS_directives;
void __VLS_ctx, __VLS_components, __VLS_intrinsics, __VLS_directives;
void {};
void {};
void {};
void {};
void {};
void {};
void {};
void {};
void {};
void {};
void {};
void {};
void {};
void {};
void {};
void {};
void {};
void {};
void {};
void {};
void {};
void {};
void {};
const __VLS_dotValueBindings = () => ({
    sent: {},
    isDevEmail: {},
    password: {},
    passwordConfirm: {},
    isSending: {},
    otpInputs: {},
    otpDigits: {},
    verifying: {},
    otpError: {},
    error: {},
});
const __VLS_template = () => {
    const { sent, isDevEmail, password, passwordConfirm, isSending, otpInputs, otpDigits, verifying, otpError, error } = __VLS_dotValueBindings();
    __VLS_asFunctionalElement1(__VLS_intrinsics.main, __VLS_intrinsics.main)({
        ...{ class: "min-h-screen bg-white antialiased" },
    });
    /** @type {__VLS_StyleScopedClasses['min-h-screen']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
    /** @type {__VLS_StyleScopedClasses['antialiased']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "grid min-h-screen md:grid-cols-2" },
    });
    /** @type {__VLS_StyleScopedClasses['grid']} */ ;
    /** @type {__VLS_StyleScopedClasses['min-h-screen']} */ ;
    /** @type {__VLS_StyleScopedClasses['md:grid-cols-2']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.aside, __VLS_intrinsics.aside)({
        ...{ class: "relative hidden min-h-screen border-r border-slate-200 bg-cover bg-center md:block" },
        ...{ style: ({ backgroundImage: `linear-gradient(rgba(12,18,36,0.2), rgba(12,18,36,0.2)), url(${__VLS_unwrap(signupHeroImage, {})[0]})` }) },
        'aria-hidden': "true",
    });
    /** @type {__VLS_StyleScopedClasses['relative']} */ ;
    /** @type {__VLS_StyleScopedClasses['hidden']} */ ;
    /** @type {__VLS_StyleScopedClasses['min-h-screen']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-r']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-cover']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['md:block']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
        ...{ class: "absolute bottom-3 left-3 rounded-lg bg-black/50 px-2 py-1 text-[10px] text-white/80" },
    });
    /** @type {__VLS_StyleScopedClasses['absolute']} */ ;
    /** @type {__VLS_StyleScopedClasses['bottom-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['left-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-black/50']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-2']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-1']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-white/80']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.a, __VLS_intrinsics.a)({
        href: "https://unsplash.com/@mikehindle",
        target: "_blank",
        rel: "noopener",
        ...{ class: "underline" },
    });
    /** @type {__VLS_StyleScopedClasses['underline']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.section, __VLS_intrinsics.section)({
        ...{ class: "flex flex-col items-center justify-center px-6 pt-12 pb-12" },
    });
    /** @type {__VLS_StyleScopedClasses['flex']} */ ;
    /** @type {__VLS_StyleScopedClasses['flex-col']} */ ;
    /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['justify-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-6']} */ ;
    /** @type {__VLS_StyleScopedClasses['pt-12']} */ ;
    /** @type {__VLS_StyleScopedClasses['pb-12']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "w-full max-w-sm" },
    });
    /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
    /** @type {__VLS_StyleScopedClasses['max-w-sm']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
        ...{ class: "mb-8" },
    });
    /** @type {__VLS_StyleScopedClasses['mb-8']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.a, __VLS_intrinsics.a)({
        href: "/",
    });
    const __VLS_0 = PayGlueLogo;
    // @ts-ignore
    const __VLS_1 = __VLS_asFunctionalComponent1(__VLS_0, new {}({
        // @ts-ignore
        size: "lg",
    }));
    const __VLS_2 = __VLS_1({
        size: "lg",
    }, ...__VLS_functionalComponentArgsRest(__VLS_1));
    __VLS_asFunctionalElement1(__VLS_intrinsics.h1, __VLS_intrinsics.h1)({
        ...{ class: "text-3xl font-bold tracking-tight text-slate-900" },
    });
    /** @type {__VLS_StyleScopedClasses['text-3xl']} */ ;
    /** @type {__VLS_StyleScopedClasses['font-bold']} */ ;
    /** @type {__VLS_StyleScopedClasses['tracking-tight']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-900']} */ ;
    if (!sent.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "mt-2 text-sm text-slate-500" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
    }
    if (!sent.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.form, __VLS_intrinsics.form)({
            ...{ onSubmit: (__VLS_unwrap(submit, {})[0]) },
            ...{ class: "mt-8 space-y-3" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-8']} */ ;
        /** @type {__VLS_StyleScopedClasses['space-y-3']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
            ...{ class: "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-400" },
        });
        /** @type {__VLS_StyleScopedClasses['mb-1.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['block']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        /** @type {__VLS_StyleScopedClasses['uppercase']} */ ;
        /** @type {__VLS_StyleScopedClasses['tracking-wide']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
            value: (__VLS_unwrap(accessKey, {})[0]),
            type: "text",
            placeholder: "License key or checkout ID",
            autocomplete: "off",
            ...{ class: "w-full rounded-xl border border-slate-300 px-4 py-3 font-mono text-sm tracking-widest text-slate-900 placeholder-slate-400 placeholder:font-sans placeholder:tracking-normal focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20" },
        });
        /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-mono']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['tracking-widest']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-900']} */ ;
        /** @type {__VLS_StyleScopedClasses['placeholder-slate-400']} */ ;
        /** @type {__VLS_StyleScopedClasses['placeholder:font-sans']} */ ;
        /** @type {__VLS_StyleScopedClasses['placeholder:tracking-normal']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:border-indigo-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:ring-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:ring-indigo-500/20']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
        __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
            ...{ class: "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-400" },
        });
        /** @type {__VLS_StyleScopedClasses['mb-1.5']} */ ;
        /** @type {__VLS_StyleScopedClasses['block']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        /** @type {__VLS_StyleScopedClasses['uppercase']} */ ;
        /** @type {__VLS_StyleScopedClasses['tracking-wide']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
            type: "email",
            placeholder: "Email address used for purchase",
            autocomplete: "email",
            ...{ class: "w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20" },
        });
        (__VLS_unwrap(email, {})[0]);
        /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-900']} */ ;
        /** @type {__VLS_StyleScopedClasses['placeholder-slate-400']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:border-indigo-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:ring-2']} */ ;
        /** @type {__VLS_StyleScopedClasses['focus:ring-indigo-500/20']} */ ;
        if (isDevEmail.value) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
            __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
                ...{ class: "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-400" },
            });
            /** @type {__VLS_StyleScopedClasses['mb-1.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['block']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
            /** @type {__VLS_StyleScopedClasses['uppercase']} */ ;
            /** @type {__VLS_StyleScopedClasses['tracking-wide']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
                type: "password",
                placeholder: "Password",
                autocomplete: "new-password",
                ...{ class: "w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20" },
            });
            (password.value);
            /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-900']} */ ;
            /** @type {__VLS_StyleScopedClasses['placeholder-slate-400']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:border-indigo-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:ring-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:ring-indigo-500/20']} */ ;
        }
        if (isDevEmail.value && password.value.length > 0) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                ...{ class: "rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 space-y-1.5" },
            });
            /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-slate-50']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['space-y-1.5']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "text-xs font-semibold uppercase tracking-wide text-slate-400 mb-2" },
            });
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
            /** @type {__VLS_StyleScopedClasses['uppercase']} */ ;
            /** @type {__VLS_StyleScopedClasses['tracking-wide']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
            /** @type {__VLS_StyleScopedClasses['mb-2']} */ ;
            const __VLS_5 = __VLS_tryAsConstant(([
                { met: __VLS_unwrap(hasUppercase, {})[0], label: 'Uppercase letter' },
                { met: __VLS_unwrap(hasLowercase, {})[0], label: 'Lowercase letter' },
                { met: __VLS_unwrap(hasNumber, {})[0], label: 'Number' },
                { met: __VLS_unwrap(hasSpecial, {})[0], label: 'Special character (e.g. !?<>@#$%)' },
                { met: __VLS_unwrap(hasLength, {})[0], label: '12 characters or more' },
            ]));
            for (const [req] of __VLS_vFor(__VLS_nonNull(__VLS_5))) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
                    key: (req.label),
                    ...{ class: "flex items-center gap-2" },
                });
                /** @type {__VLS_StyleScopedClasses['flex']} */ ;
                /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
                /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                    ...{ class: "flex h-4 w-4 flex-shrink-0 items-center justify-center rounded" },
                    ...{ class: (req.met ? 'bg-emerald-500' : 'border border-slate-300 bg-white') },
                });
                /** @type {__VLS_StyleScopedClasses['flex']} */ ;
                /** @type {__VLS_StyleScopedClasses['h-4']} */ ;
                /** @type {__VLS_StyleScopedClasses['w-4']} */ ;
                /** @type {__VLS_StyleScopedClasses['flex-shrink-0']} */ ;
                /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
                /** @type {__VLS_StyleScopedClasses['justify-center']} */ ;
                /** @type {__VLS_StyleScopedClasses['rounded']} */ ;
                if (req.met) {
                    __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
                        xmlns: "http://www.w3.org/2000/svg",
                        ...{ class: "h-2.5 w-2.5 text-white" },
                        viewBox: "0 0 20 20",
                        fill: "currentColor",
                    });
                    /** @type {__VLS_StyleScopedClasses['h-2.5']} */ ;
                    /** @type {__VLS_StyleScopedClasses['w-2.5']} */ ;
                    /** @type {__VLS_StyleScopedClasses['text-white']} */ ;
                    __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
                        'fill-rule': "evenodd",
                        d: "M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z",
                        'clip-rule': "evenodd",
                    });
                }
                __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
                    ...{ class: "text-xs" },
                    ...{ class: (req.met ? 'text-emerald-700' : 'text-slate-500') },
                });
                /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
                (req.label);
                // @ts-ignore
                [signupHeroImage, sent, sent, submit, accessKey, email, isDevEmail, isDevEmail, password, password, hasUppercase, hasLowercase, hasNumber, hasSpecial, hasLength,];
            }
        }
        if (isDevEmail.value) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({});
            __VLS_asFunctionalElement1(__VLS_intrinsics.label, __VLS_intrinsics.label)({
                ...{ class: "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-400" },
            });
            /** @type {__VLS_StyleScopedClasses['mb-1.5']} */ ;
            /** @type {__VLS_StyleScopedClasses['block']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
            /** @type {__VLS_StyleScopedClasses['uppercase']} */ ;
            /** @type {__VLS_StyleScopedClasses['tracking-wide']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
            __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
                type: "password",
                placeholder: "Confirm password",
                autocomplete: "new-password",
                ...{ class: "w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20" },
            });
            (passwordConfirm.value);
            /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-900']} */ ;
            /** @type {__VLS_StyleScopedClasses['placeholder-slate-400']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:border-indigo-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:ring-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:ring-indigo-500/20']} */ ;
            if (passwordConfirm.value && password.value !== passwordConfirm.value) {
                __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                    ...{ class: "mt-1.5 text-xs text-rose-500" },
                });
                /** @type {__VLS_StyleScopedClasses['mt-1.5']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
                /** @type {__VLS_StyleScopedClasses['text-rose-500']} */ ;
            }
        }
        const __VLS_6 = TurnstileCheck;
        // @ts-ignore
        const __VLS_7 = __VLS_asFunctionalComponent1(__VLS_6, new {}({
            // @ts-ignore
            ref: "turnstile",
            // @ts-ignore
            modelValue: (__VLS_unwrap(captchaToken, {})[0]),
        }));
        const __VLS_8 = __VLS_7({
            ref: "turnstile",
            modelValue: (__VLS_unwrap(captchaToken, {})[0]),
        }, ...__VLS_functionalComponentArgsRest(__VLS_7));
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            type: "submit",
            disabled: (!__VLS_unwrap(canSubmit, {})[0]() || isSending.value),
            ...{ class: "w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50" },
        });
        /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-indigo-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-white']} */ ;
        /** @type {__VLS_StyleScopedClasses['shadow-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['transition-opacity']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:opacity-90']} */ ;
        /** @type {__VLS_StyleScopedClasses['disabled:opacity-50']} */ ;
        (isSending.value ? (isDevEmail.value ? 'Creating account...' : 'Verifying...') : 'Create account');
    }
    else {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "mt-8" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-8']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "text-sm text-slate-500" },
        });
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.strong, __VLS_intrinsics.strong)({
            ...{ class: "text-slate-900" },
        });
        /** @type {__VLS_StyleScopedClasses['text-slate-900']} */ ;
        (__VLS_unwrap(email, {})[0]);
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ onPaste: (__VLS_unwrap(onDigitPaste, {})[0]) },
            ...{ class: "mt-4 flex justify-between gap-2" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['justify-between']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-2']} */ ;
        const __VLS_11 = __VLS_tryAsConstant((6));
        for (const [i] of __VLS_vFor(__VLS_nonNull(__VLS_11))) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
                ...{ onInput: (...[$event]) => {
                        void $event;
                        if (!!(!sent.value))
                            throw 0;
                        return (__VLS_unwrap(onDigitInput, {})[0](i - 1, $event));
                        // @ts-ignore
                        [isDevEmail, isDevEmail, passwordConfirm, passwordConfirm, passwordConfirm, password, captchaToken, canSubmit, isSending, isSending, email, onDigitPaste, onDigitInput,];
                    } },
                ...{ onKeydown: (...[$event]) => {
                        void $event;
                        if (!!(!sent.value))
                            throw 0;
                        return (__VLS_unwrap(onDigitKeydown, {})[0](i - 1, $event));
                        // @ts-ignore
                        [onDigitKeydown,];
                    } },
                key: (i - 1),
                ref: ((el) => { otpInputs.value[i - 1] = el; }),
                value: (otpDigits.value[i - 1]),
                type: "text",
                inputmode: "numeric",
                maxlength: "1",
                autocomplete: "one-time-code",
                ...{ class: "h-14 w-12 rounded-xl border border-slate-300 text-center text-lg font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20" },
            });
            /** @type {__VLS_StyleScopedClasses['h-14']} */ ;
            /** @type {__VLS_StyleScopedClasses['w-12']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-center']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-lg']} */ ;
            /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-slate-900']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:border-indigo-500']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:outline-none']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:ring-2']} */ ;
            /** @type {__VLS_StyleScopedClasses['focus:ring-indigo-500/20']} */ ;
            // @ts-ignore
            [otpInputs, otpDigits,];
        }
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            ...{ onClick: (__VLS_unwrap(verifyCode, {})[0]) },
            type: "button",
            disabled: (verifying.value || otpDigits.value.join('').length !== 6),
            ...{ class: "mt-4 w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-indigo-600']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-white']} */ ;
        /** @type {__VLS_StyleScopedClasses['shadow-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['transition-opacity']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:opacity-90']} */ ;
        /** @type {__VLS_StyleScopedClasses['disabled:opacity-50']} */ ;
        (verifying.value ? 'Signing in...' : 'Create account');
        if (otpError.value) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
                ...{ class: "mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" },
            });
            /** @type {__VLS_StyleScopedClasses['mt-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
            /** @type {__VLS_StyleScopedClasses['border']} */ ;
            /** @type {__VLS_StyleScopedClasses['border-rose-200']} */ ;
            /** @type {__VLS_StyleScopedClasses['bg-rose-50']} */ ;
            /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
            /** @type {__VLS_StyleScopedClasses['py-3']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
            /** @type {__VLS_StyleScopedClasses['text-rose-700']} */ ;
            (otpError.value);
        }
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            ...{ onClick: (__VLS_unwrap(backToEmail, {})[0]) },
            type: "button",
            ...{ class: "mt-4 text-sm font-semibold text-slate-500 hover:underline" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:underline']} */ ;
    }
    if (error.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
            ...{ class: "mt-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-rose-200']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-rose-50']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-rose-700']} */ ;
        (error.value);
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
        ...{ class: "mt-8 text-center text-sm text-slate-500" },
    });
    /** @type {__VLS_StyleScopedClasses['mt-8']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
    let __VLS_12;
    /** @ts-ignore @type { | typeof RouterLink | typeof RouterLink} */
    RouterLink;
    // @ts-ignore
    const __VLS_13 = __VLS_asFunctionalComponent1(__VLS_12, new {}({
        // @ts-ignore
        to: "/login",
        // @ts-ignore
        ...{ class: "font-semibold text-slate-900 hover:underline" },
    }));
    const __VLS_14 = __VLS_13({
        to: "/login",
        ...{ class: "font-semibold text-slate-900 hover:underline" },
    }, ...__VLS_functionalComponentArgsRest(__VLS_13));
    /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-900']} */ ;
    /** @type {__VLS_StyleScopedClasses['hover:underline']} */ ;
    var __VLS_15;
    const { default: __VLS_17 } = __VLS_nonNull(__VLS_15.slots);
    // @ts-ignore
    [verifyCode, verifying, verifying, otpDigits, otpError, otpError, backToEmail, error, error,];
    return {};
};
void [__VLS_template];
const __VLS_export = (await import('vue')).defineComponent({});
export default {};

/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/template-helpers.d.ts" />
/// <reference types="../../../../../../../../../../Users/andrenuenninghoff/.npm/_npx/2db181330ea4b15b/node_modules/@vue/language-core/types/props-fallback.d.ts" />
import { computed, ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import loginHeroImage from '../assets/login-hero.jpg';
import { capabilities, signInWithPassword } from '../lib/authProvider';
import { supabase } from '../lib/supabase';
import { usesPasswordSignIn } from '../lib/passwordSignIn';
import { useSessionStore } from '../stores/session';
import PayGlueLogo from '../components/PayGlueLogo.vue';
import TurnstileCheck from '../components/TurnstileCheck.vue';
const route = useRoute();
const router = useRouter();
const session = useSessionStore();
// Prefills the email and jumps straight to the code-entry step when arriving
// via the "open PayGlue" link in a sign-in code email -- a plain deep link
// to this step, not a magic auto-login link, so it carries no token and
// can't hit the PKCE issues that got magic links removed here in the first
// place (PG-142). For a password-sign-in address the link would be pointless
// since that branch never sends this email at all, but jumping straight to
// the (unreachable, because the password form short-circuits it) code screen
// for one isn't harmful either -- not worth a second check here.
const email = ref(route.query.email || '');
const password = ref('');
const captchaToken = ref(null);
// A Turnstile token is single use, so every attempt that spent one asks for
// a fresh one afterwards, whether it worked or not.
const turnstile = ref(null);
const isSending = ref(false);
const sent = ref(Boolean(route.query.email));
// PG-142: replaced clickable magic links with a 6-digit code entered on
// this page. Clicking a link required exchanging a PKCE code via
// Supabase's own /token endpoint, which was hitting an intermittent,
// sometimes 20s+ delay on this project before the flow_state it just wrote
// became readable again -- not something a client-side retry could paper
// over without a broken wait-and-hope UX. verifyOtp() takes the typed code
// straight to Supabase in one request with no such indirection.
const otpDigits = ref(['', '', '', '', '', '']);
const otpInputs = ref([]);
const verifying = ref(false);
const otpError = ref(null);
// Populated by AuthCallbackView when a sign-in link fails to exchange for a
// session (expired, already used, or invalid) so the user sees why instead
// of landing back here with no explanation.
const error = ref(route.query.error || null);
const failedAttempts = ref(0);
const oauthLoading = ref(null);
const signInWithOAuth = async (provider) => {
    error.value = null;
    oauthLoading.value = provider;
    const { error: authError } = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (authError) {
        error.value = authError.message;
        oauthLoading.value = null;
    }
    // On success the browser navigates away to the provider's consent screen,
    // nothing further to do here.
};
// Two ways to end up on the password form. Either the installation keeps its
// own accounts and has no magic link to send (PG-237), or the address is one
// the operator named through VITE_PASSWORD_SIGNIN_EMAILS. See
// lib/passwordSignIn.ts for the reasoning and the syntax.
const caps = capabilities();
const usesPassword = computed(() => !caps.magicLink || usesPasswordSignIn(email.value));
const canSubmit = computed(() => {
    if (!email.value.trim().includes('@'))
        return false;
    if (usesPassword.value)
        return password.value.length > 0;
    return Boolean(captchaToken.value);
});
const submit = async () => {
    if (!canSubmit.value)
        return;
    error.value = null;
    isSending.value = true;
    if (usesPassword.value) {
        try {
            await signInWithPassword(email.value.trim(), password.value);
        }
        catch (authError) {
            isSending.value = false;
            error.value = authError instanceof Error ? authError.message : 'Email or password is incorrect.';
            failedAttempts.value++;
            return;
        }
        isSending.value = false;
        await session.bootstrap();
        router.replace({ name: 'tenant-select' });
        return;
    }
    const { error: authError } = await supabase.auth.signInWithOtp({
        email: email.value.trim(),
        options: {
            emailRedirectTo: `${window.location.origin}/auth/callback`,
            captchaToken: captchaToken.value,
            shouldCreateUser: false,
        },
    });
    isSending.value = false;
    turnstile.value?.reset();
    if (authError) {
        error.value = authError.message;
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
void {};
void {};
const __VLS_dotValueBindings = () => ({
    sent: {},
    usesPassword: {},
    caps: {},
    oauthLoading: {},
    canSubmit: {},
    isSending: {},
    otpInputs: {},
    otpDigits: {},
    verifying: {},
    otpError: {},
    error: {},
});
const __VLS_template = () => {
    const { sent, usesPassword, caps, oauthLoading, canSubmit, isSending, otpInputs, otpDigits, verifying, otpError, error } = __VLS_dotValueBindings();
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
        (usesPassword.value ? 'Sign in with your email and password.' : "Enter your email and we'll send a magic link.");
    }
    if (!sent.value && caps.value.oauth) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "mt-8 space-y-3" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-8']} */ ;
        /** @type {__VLS_StyleScopedClasses['space-y-3']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            ...{ onClick: (...[$event]) => {
                    void $event;
                    if (!(!sent.value && caps.value.oauth))
                        throw 0;
                    return (__VLS_unwrap(signInWithOAuth, {})[0]('google'));
                    // @ts-ignore
                    [sent, sent, usesPassword, caps, signInWithOAuth,];
                } },
            type: "button",
            disabled: (oauthLoading.value !== null),
            ...{ class: "flex w-full items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-medium text-slate-700 shadow-sm transition-opacity hover:bg-slate-50 disabled:opacity-50" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['justify-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-slate-300']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-white']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-700']} */ ;
        /** @type {__VLS_StyleScopedClasses['shadow-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['transition-opacity']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:bg-slate-50']} */ ;
        /** @type {__VLS_StyleScopedClasses['disabled:opacity-50']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
            ...{ class: "h-[18px] w-[18px]" },
            viewBox: "0 0 18 18",
        });
        /** @type {__VLS_StyleScopedClasses['h-[18px]']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-[18px]']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
            fill: "#4285F4",
            d: "M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.874 2.684-6.615z",
        });
        __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
            fill: "#34A853",
            d: "M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332C2.438 15.983 5.482 18 9 18z",
        });
        __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
            fill: "#FBBC05",
            d: "M3.964 10.71c-.18-.54-.282-1.117-.282-1.71s.102-1.17.282-1.71V4.958H.957C.348 6.173 0 7.548 0 9s.348 2.827.957 4.042l3.007-2.332z",
        });
        __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
            fill: "#EA4335",
            d: "M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0 5.482 0 2.438 2.017.957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z",
        });
        (oauthLoading.value === 'google' ? 'Redirecting...' : 'Continue with Google');
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            ...{ onClick: (...[$event]) => {
                    void $event;
                    if (!(!sent.value && caps.value.oauth))
                        throw 0;
                    return (__VLS_unwrap(signInWithOAuth, {})[0]('github'));
                    // @ts-ignore
                    [oauthLoading, oauthLoading, signInWithOAuth,];
                } },
            type: "button",
            disabled: (oauthLoading.value !== null),
            ...{ class: "flex w-full items-center justify-center gap-3 rounded-xl bg-[#181717] px-4 py-3 text-sm font-medium text-white shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-full']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['justify-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-[#181717]']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['font-medium']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-white']} */ ;
        /** @type {__VLS_StyleScopedClasses['shadow-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['transition-opacity']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:opacity-90']} */ ;
        /** @type {__VLS_StyleScopedClasses['disabled:opacity-50']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.svg, __VLS_intrinsics.svg)({
            ...{ class: "h-[18px] w-[18px]" },
            viewBox: "0 0 16 16",
            fill: "currentColor",
        });
        /** @type {__VLS_StyleScopedClasses['h-[18px]']} */ ;
        /** @type {__VLS_StyleScopedClasses['w-[18px]']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.path)({
            d: "M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z",
        });
        (oauthLoading.value === 'github' ? 'Redirecting...' : 'Continue with GitHub');
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "flex items-center gap-3 pt-1" },
        });
        /** @type {__VLS_StyleScopedClasses['flex']} */ ;
        /** @type {__VLS_StyleScopedClasses['items-center']} */ ;
        /** @type {__VLS_StyleScopedClasses['gap-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['pt-1']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div)({
            ...{ class: "h-px flex-1 bg-slate-200" },
        });
        /** @type {__VLS_StyleScopedClasses['h-px']} */ ;
        /** @type {__VLS_StyleScopedClasses['flex-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-slate-200']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.span, __VLS_intrinsics.span)({
            ...{ class: "text-xs text-slate-400" },
        });
        /** @type {__VLS_StyleScopedClasses['text-xs']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-slate-400']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.div)({
            ...{ class: "h-px flex-1 bg-slate-200" },
        });
        /** @type {__VLS_StyleScopedClasses['h-px']} */ ;
        /** @type {__VLS_StyleScopedClasses['flex-1']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-slate-200']} */ ;
    }
    if (!sent.value) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.form, __VLS_intrinsics.form)({
            ...{ onSubmit: (__VLS_unwrap(submit, {})[0]) },
            ...{ class: "mt-3 space-y-3" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['space-y-3']} */ ;
        __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
            type: "email",
            placeholder: "Email address",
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
        if (usesPassword.value) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
                type: "password",
                placeholder: "Password",
                autocomplete: "current-password",
                ...{ class: "w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20" },
            });
            (__VLS_unwrap(password, {})[0]);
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
        if (!usesPassword.value) {
            const __VLS_5 = TurnstileCheck;
            // @ts-ignore
            const __VLS_6 = __VLS_asFunctionalComponent1(__VLS_5, new {}({
                // @ts-ignore
                ref: "turnstile",
                // @ts-ignore
                modelValue: (__VLS_unwrap(captchaToken, {})[0]),
            }));
            const __VLS_7 = __VLS_6({
                ref: "turnstile",
                modelValue: (__VLS_unwrap(captchaToken, {})[0]),
            }, ...__VLS_functionalComponentArgsRest(__VLS_6));
        }
        __VLS_asFunctionalElement1(__VLS_intrinsics.button, __VLS_intrinsics.button)({
            type: "submit",
            disabled: (!canSubmit.value || isSending.value),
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
        (isSending.value ? (usesPassword.value ? 'Signing in...' : 'Sending...') : (usesPassword.value ? 'Sign in' : 'Sign in with email'));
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
        const __VLS_10 = __VLS_tryAsConstant((6));
        for (const [i] of __VLS_vFor(__VLS_nonNull(__VLS_10))) {
            __VLS_asFunctionalElement1(__VLS_intrinsics.input)({
                ...{ onInput: (...[$event]) => {
                        void $event;
                        if (!!(!sent.value))
                            throw 0;
                        return (__VLS_unwrap(onDigitInput, {})[0](i - 1, $event));
                        // @ts-ignore
                        [oauthLoading, oauthLoading, sent, submit, email, email, usesPassword, usesPassword, usesPassword, usesPassword, password, captchaToken, canSubmit, isSending, isSending, onDigitPaste, onDigitInput,];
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
        (verifying.value ? 'Signing in...' : 'Sign in');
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
    if (__VLS_unwrap(failedAttempts, {})[0] >= 3) {
        __VLS_asFunctionalElement1(__VLS_intrinsics.div, __VLS_intrinsics.div)({
            ...{ class: "mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800" },
        });
        /** @type {__VLS_StyleScopedClasses['mt-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['rounded-xl']} */ ;
        /** @type {__VLS_StyleScopedClasses['border']} */ ;
        /** @type {__VLS_StyleScopedClasses['border-amber-200']} */ ;
        /** @type {__VLS_StyleScopedClasses['bg-amber-50']} */ ;
        /** @type {__VLS_StyleScopedClasses['px-4']} */ ;
        /** @type {__VLS_StyleScopedClasses['py-3']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-amber-800']} */ ;
        let __VLS_11;
        /** @ts-ignore @type { | typeof RouterLink | typeof RouterLink} */
        RouterLink;
        // @ts-ignore
        const __VLS_12 = __VLS_asFunctionalComponent1(__VLS_11, new {}({
            // @ts-ignore
            to: "/reset-password",
            // @ts-ignore
            ...{ class: "font-semibold text-amber-900 underline hover:text-amber-700" },
        }));
        const __VLS_13 = __VLS_12({
            to: "/reset-password",
            ...{ class: "font-semibold text-amber-900 underline hover:text-amber-700" },
        }, ...__VLS_functionalComponentArgsRest(__VLS_12));
        /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
        /** @type {__VLS_StyleScopedClasses['text-amber-900']} */ ;
        /** @type {__VLS_StyleScopedClasses['underline']} */ ;
        /** @type {__VLS_StyleScopedClasses['hover:text-amber-700']} */ ;
        var __VLS_14;
        const { default: __VLS_16 } = __VLS_nonNull(__VLS_14.slots);
        // @ts-ignore
        [verifyCode, verifying, verifying, otpDigits, otpError, otpError, backToEmail, error, error, failedAttempts,];
    }
    __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
        ...{ class: "mt-8 text-center text-sm text-slate-500" },
    });
    /** @type {__VLS_StyleScopedClasses['mt-8']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-sm']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-500']} */ ;
    let __VLS_17;
    /** @ts-ignore @type { | typeof RouterLink | typeof RouterLink} */
    RouterLink;
    // @ts-ignore
    const __VLS_18 = __VLS_asFunctionalComponent1(__VLS_17, new {}({
        // @ts-ignore
        to: "/signup",
        // @ts-ignore
        ...{ class: "font-semibold text-slate-900 hover:underline" },
    }));
    const __VLS_19 = __VLS_18({
        to: "/signup",
        ...{ class: "font-semibold text-slate-900 hover:underline" },
    }, ...__VLS_functionalComponentArgsRest(__VLS_18));
    /** @type {__VLS_StyleScopedClasses['font-semibold']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-slate-900']} */ ;
    /** @type {__VLS_StyleScopedClasses['hover:underline']} */ ;
    var __VLS_20;
    const { default: __VLS_22 } = __VLS_nonNull(__VLS_20.slots);
    __VLS_asFunctionalElement1(__VLS_intrinsics.aside, __VLS_intrinsics.aside)({
        ...{ class: "relative hidden min-h-screen border-l border-slate-200 bg-cover bg-center md:block" },
        ...{ style: ({ backgroundImage: `linear-gradient(rgba(12,18,36,0.18), rgba(12,18,36,0.18)), url(${__VLS_unwrap(loginHeroImage, {})[0]})` }) },
        'aria-hidden': "true",
    });
    /** @type {__VLS_StyleScopedClasses['relative']} */ ;
    /** @type {__VLS_StyleScopedClasses['hidden']} */ ;
    /** @type {__VLS_StyleScopedClasses['min-h-screen']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-l']} */ ;
    /** @type {__VLS_StyleScopedClasses['border-slate-200']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-cover']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-center']} */ ;
    /** @type {__VLS_StyleScopedClasses['md:block']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.p, __VLS_intrinsics.p)({
        ...{ class: "absolute bottom-3 right-3 rounded-lg bg-black/50 px-2 py-1 text-[10px] text-white/80" },
    });
    /** @type {__VLS_StyleScopedClasses['absolute']} */ ;
    /** @type {__VLS_StyleScopedClasses['bottom-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['right-3']} */ ;
    /** @type {__VLS_StyleScopedClasses['rounded-lg']} */ ;
    /** @type {__VLS_StyleScopedClasses['bg-black/50']} */ ;
    /** @type {__VLS_StyleScopedClasses['px-2']} */ ;
    /** @type {__VLS_StyleScopedClasses['py-1']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-[10px]']} */ ;
    /** @type {__VLS_StyleScopedClasses['text-white/80']} */ ;
    __VLS_asFunctionalElement1(__VLS_intrinsics.a, __VLS_intrinsics.a)({
        href: "https://unsplash.com/@philharv3y",
        target: "_blank",
        rel: "noopener",
        ...{ class: "underline" },
    });
    /** @type {__VLS_StyleScopedClasses['underline']} */ ;
    // @ts-ignore
    [loginHeroImage,];
    return {};
};
void [__VLS_template];
const __VLS_export = (await import('vue')).defineComponent({});
export default {};

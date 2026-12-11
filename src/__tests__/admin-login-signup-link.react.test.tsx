/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi, afterEach } from "vitest"
import "@testing-library/jest-dom/vitest"
import { render, screen, cleanup } from "@testing-library/react"

vi.mock("next-auth/react", () => ({ signIn: vi.fn() }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))

import LoginForm from "@/app/admin/login/LoginForm"

// #1671: the hosted service's sign-in page offers « Demander un espace », last under the form.
const SIGNUP = "Pas encore d'espace ? Demander un espace"

describe("sign-in page: « Demander un espace »", () => {
  afterEach(() => { cleanup(); vi.unstubAllEnvs(); vi.resetModules() })

  it("is a plain text link to /inscription, after the two existing links, when asked", () => {
    render(<LoginForm showSignupLink />)
    const link = screen.getByRole("link", { name: SIGNUP })
    expect(link).toHaveAttribute("href", "/inscription")
    const forgot = screen.getByRole("link", { name: "Mot de passe oublié ?" })
    const reactivate = screen.getByRole("link", { name: /Le réactiver/ })
    expect(forgot.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(reactivate.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // The one primary button stays « Se connecter ».
    expect(screen.getAllByRole("button")).toHaveLength(1)
  })

  it("is absent by default", () => {
    render(<LoginForm />)
    expect(screen.queryByRole("link", { name: SIGNUP })).toBeNull()
  })

  it("the page shows it on the hosted service and not on another instance, read at request time", async () => {
    vi.stubEnv("HOSTED_SERVICE", "true")
    vi.resetModules()
    const hosted = await import("@/app/admin/login/page")
    expect(hosted.dynamic).toBe("force-dynamic")
    render(hosted.default())
    expect(screen.getByRole("link", { name: SIGNUP })).toHaveAttribute("href", "/inscription")
    cleanup()

    vi.stubEnv("HOSTED_SERVICE", "false")
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://benevoles.example.org")
    vi.resetModules()
    const other = await import("@/app/admin/login/page")
    render(other.default())
    expect(screen.queryByRole("link", { name: SIGNUP })).toBeNull()
  })
})

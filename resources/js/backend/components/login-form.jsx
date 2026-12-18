import { Button } from "@backend/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@backend/components/ui/card"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldSeparator,
} from "@backend/components/ui/field"
import { Input } from "@backend/components/ui/input"
import { cn } from "@backend/lib/utils"


export function LoginForm({
    formData, errors, handleFormData,loading,
  className,
  ...props
}) {


    console.log(formData.email);
  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <Card>
        <CardHeader className="text-center">
          <CardTitle className="text-xl">Welcome back</CardTitle>
          <CardDescription>
            Login with your Apple or Google account
          </CardDescription>
        </CardHeader>
        <CardContent>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="email">Email</FieldLabel>
                <Input id="email" type="email" value={formData.email}  onChange={handleFormData} placeholder="m@example.com" required />
                <p className="text-red-500 text-sm ">
                    {errors.email?.[0]}
                </p>
              </Field>
              <Field>
                <div className="flex items-center">
                  <FieldLabel htmlFor="password">Password</FieldLabel>
                  <a href="#" className="ml-auto text-sm underline-offset-4 hover:underline">
                    Forgot your password?
                  </a>
                </div>
                <Input id="password" value={formData.password}  onChange={handleFormData} type="password" required />
                <p className="text-red-500 text-sm ">
                {errors.password?.[0]}
            </p>
              </Field>
              <Field>
                <Button type="submit">{loading ? "Logging in..." : "Login"}</Button>
              </Field>
            </FieldGroup>
        </CardContent>
      </Card>
      <FieldDescription className="px-6 text-center">
        By clicking continue, you agree to our <a href="#">Terms of Service</a>{" "}
        and <a href="#">Privacy Policy</a>.
      </FieldDescription>
    </div>
  );
}

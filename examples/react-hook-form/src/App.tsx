import { valibotResolver } from "@hookform/resolvers/valibot";
import { zodResolver } from "@hookform/resolvers/zod";
import { CreateUserRequestValibotSchema } from "./gen/example/v1/user_valibot";
import { CreateUserRequestZodSchema } from "./gen/example/v1/user_zod";
import { UserForm } from "./UserForm";

export function App() {
  return (
    <main>
      <h1>protoc-gen-pvschema-ts with react-hook-form</h1>
      <div className="forms">
        <UserForm title="Valibot" resolver={valibotResolver(CreateUserRequestValibotSchema)} />
        <UserForm title="Zod" resolver={zodResolver(CreateUserRequestZodSchema)} />
      </div>
    </main>
  );
}

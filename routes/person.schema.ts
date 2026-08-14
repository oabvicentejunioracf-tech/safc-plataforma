import { z } from 'zod';

export const createPersonSchema = z.object({
  tenantId: z.string().min(1, "O tenantId é obrigatório"),
  name: z.string().min(3, "O nome deve ter pelo menos 3 caracteres"),
  type: z.enum(['CLIENT', 'LAWYER'], {
    errorMap: () => ({ message: "O tipo deve ser CLIENT ou LAWYER" })
  })
});
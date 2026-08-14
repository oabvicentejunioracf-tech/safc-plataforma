import { Request, Response } from 'express';
import { prisma } from '../services/prisma.service';
import { createPersonSchema } from '../routes/person.schema';

// Função para buscar todas as pessoas
export const getAllPeople = async (req: Request, res: Response) => {
  try {
    const people = await prisma.person.findMany();
    res.json(people);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

// Função para criar uma nova pessoa
export const createPerson = async (req: Request, res: Response) => {
  try {
    const validatedData = createPersonSchema.parse(req.body);
    const person = await prisma.person.create({ data: validatedData });
    res.json(person);
  } catch (error: any) {
    if (error.errors) return res.status(400).json({ errors: error.errors });
    res.status(500).json({ error: error.message });
  }
};

// Função para buscar por ID
export const getPersonById = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const person = await prisma.person.findUnique({ where: { id } });
    if (!person) return res.status(404).json({ error: "Pessoa não encontrada" });
    res.json(person);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

// Função para atualizar
export const updatePerson = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const data = req.body;
    const person = await prisma.person.update({ where: { id }, data });
    res.json(person);
  } catch (error: any) {
    res.status(400).json({ error: "Erro ao atualizar: " + error.message });
  }
};

// Função para deletar
export const deletePerson = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    await prisma.person.delete({ where: { id } });
    res.status(204).send();
  } catch (error: any) {
    res.status(500).json({ error: "Erro ao deletar: " + error.message });
  }
};
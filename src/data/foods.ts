/** Composición aproximada en fracción de peso fresco (valores orientativos, configurables). */
export interface FoodDef { name: string; cat: 'Proteínas' | 'Carbohidratos' | 'Semillas' | 'Agua'; mg: number; protein: number; fat: number; carb: number; water: number; spoilHours: number }
export const FOODS: Record<string, FoodDef> = {
  grillo: { name: 'Grillo', cat: 'Proteínas', mg: 300, protein: 0.18, fat: 0.06, carb: 0.02, water: 0.72, spoilHours: 48 },
  tenebrio: { name: 'Tenebrio', cat: 'Proteínas', mg: 120, protein: 0.19, fat: 0.13, carb: 0.02, water: 0.62, spoilHours: 48 },
  mosca: { name: 'Mosca', cat: 'Proteínas', mg: 20, protein: 0.2, fat: 0.05, carb: 0.01, water: 0.7, spoilHours: 36 },
  cucaracha: { name: 'Ninfa de cucaracha', cat: 'Proteínas', mg: 200, protein: 0.2, fat: 0.1, carb: 0.02, water: 0.65, spoilHours: 48 },
  gelatina: { name: 'Gelatina proteica', cat: 'Proteínas', mg: 250, protein: 0.15, fat: 0.03, carb: 0.12, water: 0.68, spoilHours: 60 },
  agua_azucarada: { name: 'Agua azucarada', cat: 'Carbohidratos', mg: 150, protein: 0, fat: 0, carb: 0.25, water: 0.75, spoilHours: 48 },
  miel: { name: 'Miel diluida', cat: 'Carbohidratos', mg: 150, protein: 0, fat: 0, carb: 0.4, water: 0.6, spoilHours: 72 },
  semillas: { name: 'Mezcla de semillas', cat: 'Semillas', mg: 500, protein: 0.14, fat: 0.1, carb: 0.6, water: 0.09, spoilHours: 2160 },
  agua: { name: 'Agua en bebedero', cat: 'Agua', mg: 1000, protein: 0, fat: 0, carb: 0, water: 1, spoilHours: 720 },
};

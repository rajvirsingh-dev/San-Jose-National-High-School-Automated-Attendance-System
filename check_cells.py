import openpyxl

wb = openpyxl.load_workbook('sf2_template.xlsx')
ws = wb.active

for col in range(1, 35):
    val = ws.cell(row=10, column=col).value
    if val:
        print(f"R10C{col}: {val}")
    
    val2 = ws.cell(row=11, column=col).value
    if val2:
        print(f"R11C{col}: {val2}")

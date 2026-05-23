import * as UI from "@minecraft/server-ui"
import LanguageSystem from "./LanguageSystem"

const tr = (player, value) => LanguageSystem.translateString(player, value)
const isObjectOptions = (value) => value !== undefined && value !== null && typeof value === "object" && !Array.isArray(value)

export const FormCancelationReason = UI.FormCancelationReason
export const ActionFormResponse = UI.ActionFormResponse
export const ModalFormResponse = UI.ModalFormResponse
export const MessageFormResponse = UI.MessageFormResponse

export class ActionFormData {
  constructor() { this.ops = [] }
  title(text) { this.ops.push(["title", text]); return this }
  body(text) { this.ops.push(["body", text]); return this }
  button(text, iconPath) { this.ops.push(["button", text, iconPath]); return this }
  async show(player) {
    const form = new UI.ActionFormData()
    for (const op of this.ops) {
      if (op[0] === "title") form.title(tr(player, op[1]))
      else if (op[0] === "body") form.body(tr(player, op[1]))
      else if (op[0] === "button") form.button(tr(player, op[1]), op[2])
    }
    return await form.show(player)
  }
}

export class MessageFormData {
  constructor() { this.ops = [] }
  title(text) { this.ops.push(["title", text]); return this }
  body(text) { this.ops.push(["body", text]); return this }
  button1(text) { this.ops.push(["button1", text]); return this }
  button2(text) { this.ops.push(["button2", text]); return this }
  async show(player) {
    const form = new UI.MessageFormData()
    for (const op of this.ops) {
      if (op[0] === "title") form.title(tr(player, op[1]))
      else if (op[0] === "body") form.body(tr(player, op[1]))
      else if (op[0] === "button1") form.button1(tr(player, op[1]))
      else if (op[0] === "button2") form.button2(tr(player, op[1]))
    }
    return await form.show(player)
  }
}

export class ModalFormData {
  constructor() { this.ops = [] }
  title(text) { this.ops.push(["title", text]); return this }
  textField(label, placeholderText, defaultValue) { this.ops.push(["textField", label, placeholderText, defaultValue]); return this }
  dropdown(label, options, defaultValueIndex) { this.ops.push(["dropdown", label, options, defaultValueIndex]); return this }
  label(text) { this.ops.push(["label", text]); return this }
  divider() { this.ops.push(["divider"]); return this }
  slider(label, minimumValue, maximumValue, valueStep, defaultValue) { this.ops.push(["slider", label, minimumValue, maximumValue, valueStep, defaultValue]); return this }
  toggle(label, defaultValue) { this.ops.push(["toggle", label, defaultValue]); return this }
  submitButton(text) { this.ops.push(["submitButton", text]); return this }
  async show(player) {
    const form = new UI.ModalFormData()
    for (const op of this.ops) {
      if (op[0] === "title") {
        form.title(tr(player, op[1]))
      } else if (op[0] === "textField") {
        const args = [tr(player, op[1]), tr(player, op[2])]
        if (op.length > 3 && op[3] !== undefined) {
          const textFieldOptions = isObjectOptions(op[3]) ? op[3] : { defaultValue: `${op[3]}` }
          args.push(textFieldOptions)
        }
        form.textField(...args)
      } else if (op[0] === "dropdown") {
        const args = [tr(player, op[1]), Array.isArray(op[2]) ? op[2].map(v => tr(player, v)) : op[2]]
        if (op.length > 3 && op[3] !== undefined) {
          const dropdownOptions = isObjectOptions(op[3]) ? op[3] : { defaultValueIndex: op[3] }
          args.push(dropdownOptions)
        }
        form.dropdown(...args)
      } else if (op[0] === "label" && form.label) {
        form.label(tr(player, op[1]))
      } else if (op[0] === "divider" && form.divider) {
        form.divider()
      } else if (op[0] === "slider") {
        const args = [tr(player, op[1]), op[2], op[3]]
        if (op.length > 4 && op[4] !== undefined) {
          let sliderOptions
          if (isObjectOptions(op[4])) {
            sliderOptions = op[4]
          } else {
            sliderOptions = { valueStep: op[4] }
            if (op.length > 5 && op[5] !== undefined) sliderOptions.defaultValue = op[5]
          }
          args.push(sliderOptions)
        }
        form.slider(...args)
      } else if (op[0] === "toggle") {
        const args = [tr(player, op[1])]
        if (op.length > 2 && op[2] !== undefined) {
          const toggleOptions = isObjectOptions(op[2]) ? op[2] : { defaultValue: op[2] }
          args.push(toggleOptions)
        }
        form.toggle(...args)
      } else if (op[0] === "submitButton" && form.submitButton) {
        form.submitButton(tr(player, op[1]))
      }
    }
    const result = await form.show(player)
    if (result.formValues) Object.defineProperty(result, 'formValues', {
      value: result.formValues.filter((value) => value != undefined),
      writable: true
    })
    return result
  }
}

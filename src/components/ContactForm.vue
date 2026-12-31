<template>
  <form @submit.prevent="send" class="text-lg lg:text-2xl space-y-6 lg:space-y-8">
    <p v-show="error" role="alert" class="text-brand-primary">
      An error occurred. Please try your request again.
    </p>
    <div v-show="success" role="status" class="text-green-600 space-y-4">
      <p>Thank you for your interest in LifePlus. We have received your enquiry and we will be in touch with you soon.</p>
      <p>If you have submitted an employment application, then we will contact you directly if you have been selected for the next stage of the application process.</p>
    </div>
    <div>
      <p class="font-medium mb-2">What would you like to contact us about? <span class="text-red-600">*</span></p>
      <div class="text-gray-700 space-y-2 mb-6">
        <div class="flex items-center">
          <input v-model="data.question" value="Career opportunities" id="enquiries" required name="question" type="radio" class="focus:ring-brand-turquoise h-4 w-4 text-brand-turquoise border-gray-300" />
          <label for="enquiries" class="ml-3 block text-black">
            Career opportunities
          </label>
        </div>
        <div class="flex items-center">
          <input v-model="data.question" value="Making a donation" id="opps" name="question" type="radio" class="focus:ring-brand-turquoise h-4 w-4 text-brand-turquoise border-gray-300" />
          <label for="opps" class="ml-3 block text-black">
            Making a donation
          </label>
        </div>
        <!-- <div class="flex items-center">
          <input v-model="data.question" value="US Employment" id="us-emp" name="question" type="radio" class="focus:ring-brand-turquoise h-4 w-4 text-brand-turquoise border-gray-300" />
          <label for="us-emp" class="ml-3 block text-black">
            US Employment
          </label>
        </div> -->
        <div class="flex items-center">
          <input v-model="data.question" value="Partner with LifePlus" id="other-details" name="question" type="radio" class="focus:ring-brand-turquoise h-4 w-4 text-brand-turquoise border-gray-300" />
          <label for="other-details" class="ml-3 block text-black">
            Partner with LifePlus
          </label>
        </div>
        <div class="flex items-center">
          <input v-model="data.question" value="Student records request" id="record-request" name="question" type="radio" class="focus:ring-brand-turquoise h-4 w-4 text-brand-turquoise border-gray-300" />
          <label for="record-request" class="ml-3 block text-black">
            Student records request
          </label>
        </div>
      </div>
    </div>

    <div>
      <div class="mb-1">
        <label class="font-medium" for="name">Your name? <span class="text-red-600">*</span></label>
      </div>
      <div>
        <AppInput v-model="data.name" minlength="3" maxlength="50" id="name" placeholder="Jane Smith" required />
      </div>
    </div>
    <div v-if="data.question === 'Student records request'">
      <div class="mb-1">
        <label class="font-medium" for="school">School attended? <span class="text-red-600">*</span></label>
      </div>
      <div>
        <select v-model="data.school" id="school" required class="border-gray-300 focus:ring-brand-turquoise focus:border-brand-turquoise focus:outline-none rounded-md text-lg w-full">
          <option disabled value="">Select a school</option>
          <option v-for="(label, code) in schools" :key="code" :value="code">{{ label }}</option>
        </select>
      </div>
    </div>
    <div v-if="data.question === 'Student records request'">
      <div class="mb-1">
        <label class="font-medium" for="years">Years attended? <span class="text-red-600">*</span></label>
      </div>
      <div>
        <select v-model="data.years" id="years" required class="border-gray-300 focus:ring-brand-turquoise focus:border-brand-turquoise focus:outline-none rounded-md text-lg w-full">
          <option disabled value="">Select how many years</option>
          <option v-for="year in years" :key="year" :value="year">{{ year }}</option>
        </select>
      </div>
    </div>
    <div v-if="data.question === 'Student records request'">
      <div class="mb-1">
        <label class="font-medium" for="dob">Date of birth? <span class="text-red-600">*</span></label>
      </div>
      <div>
        <AppInput v-model="data.dob" type="date" id="dob" :max="today || undefined" required />
      </div>
    </div>
    <div>
      <div class="mb-1">
        <label class="font-medium" for="email">Your email? <span class="text-red-600">*</span></label>
      </div>
      <div>
        <AppInput v-model="data.email" maxlength="100" type="email" id="email" placeholder="jane@gmail.com" required />
      </div>
    </div>
    <div>
      <div class="mb-1">
        <label class="font-medium" for="phone">Your phone number (including country code)</label>
      </div>
      <div>
        <AppInput v-model="data.phone" maxlength="50" type="tel" id="phone" placeholder="########" />
      </div>
    </div>
    <div>
      <div class="mb-1">
        <label class="font-medium" for="message">Message</label>
      </div>
      <div>
        <AppTextarea v-model="data.message" :maxlength="limits.message" id="message" />
      </div>
    </div>

    <div>
      <button :disabled="loading" class="inline-flex items-center space-x-4 group font-bold h-12">
        <span>{{ loading ? 'Sending...' : 'Send enquiry...' }}</span>
        <transition
          leave-active-class="transition-all ease-in-out duration-500"
          leave-from-class="translate-x-0 opacity-100"
          leave-to-class="translate-x-4 opacity-0"
        >
          <div v-if="!loading" class="flex-1 h-12 w-12 mx-auto flex items-center justify-center rounded-full bg-brand-primary text-white transition-transform group-hover:translate-x-2">
            <ArrowRightIcon class="w-5 h-5 fill-current" />
          </div>
        </transition>
      </button>
    </div>
  </form>
</template>

<script>
import { ref, reactive, onMounted } from 'vue'
import axios from 'axios'
import options from '../contact-options.json'
import AppInput from '../components/forms/AppInput.vue'
import AppTextarea from '../components/forms/AppTextarea.vue'
import ArrowRightIcon from './icons/ArrowRightIcon.vue'

export default {
  components: {
    AppInput,
    AppTextarea,
    ArrowRightIcon,
  },

  setup () {
    const loading = ref(false)
    const data = reactive({
      question: '',
      name: '',
      email: '',
      phone: '',
      message: '',
      school: '',
      years: '',
      dob: '',
    })
    const error = ref(false)
    const success = ref(false)
    const today = ref('')
    onMounted(() => {
      today.value = new Date().toISOString().slice(0, 10)
    })
    const send = async () => {
      if (loading.value) return
      error.value = false
      success.value = false
      loading.value = true

      try {
        const { school, years, dob, ...inquiry } = data
        if (data.question === 'Student records request') {
          Object.assign(inquiry, { school, years, dob })
        }
        await axios.post('/.netlify/functions/submit-contact', inquiry)
        success.value = true
        data.question = ''
        data.name = ''
        data.email = ''
        data.phone = ''
        data.message = ''
        data.school = ''
        data.years = ''
        data.dob = ''
      } catch (e) {
        error.value = true
      }

      loading.value = false
    }

    return {
      ...options,
      data,
      send,
      loading,
      error,
      success,
      today,
    }
  },
}
</script>

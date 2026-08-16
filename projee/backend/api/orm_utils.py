from django.forms.models import model_to_dict


def row_to_dict(instance):
    if instance is None:
        return None
    return model_to_dict(instance)


def rows_to_dicts(queryset):
    return [row_to_dict(instance) for instance in queryset]


def model_field_names(model):
    return {field.name for field in model._meta.fields}


def has_model_field(model, field_name):
    return field_name in model_field_names(model)
